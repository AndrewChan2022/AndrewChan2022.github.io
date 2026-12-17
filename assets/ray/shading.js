import {width, height, unit, view, projectShadows} from "./scene.js";

const palette = [[37,93,230], [239,93,23], [43,54,77], [228,236,245], [15,29,51], [137,249,255], [67,80,100]];
const rim = unit([-1, -1, 1]);
const sheen = halfVector(rim);

function halfVector(direction)
{
    return unit([direction[0] + view[0], direction[1] + view[1], direction[2] + view[2]]);
}

function lightVectors(angle)
{
    const azimuth = Math.atan2(0.45, 0.6) + angle * Math.PI / 180;
    const sun = unit([0.75 * Math.cos(azimuth), 0.75 * Math.sin(azimuth), 0.85]);
    const halfway = halfVector(sun);
    return {sun, halfway};
}

function positiveDot(x, y, z, v)
{
    return Math.max(0, x * v[0] + y * v[1] + z * v[2]);
}

function shadeBody(rgb, p, buffer, settings, lights)
{
    const i = 3 * p;
    const id = buffer.id[p];
    const x = buffer.normal[i];
    const y = buffer.normal[i + 1];
    const z = buffer.normal[i + 2];
    const material = buffer.bodies[id].material;
    const base = palette[material];
    switch (settings.mode)
    {
        case "depth":
        {
            const gray = 144 + 185 * buffer.depth[p];
            rgb.fill(gray, i, i + 3);
            return;
        }
        case "normal":
        {
            rgb[i] = (x + 1) * 127.5;
            rgb[i + 1] = (y + 1) * 127.5;
            rgb[i + 2] = (z + 1) * 127.5;
            return;
        }
        case "id":
        {
            rgb[i] = 65 + (id * 137) % 191;
            rgb[i + 1] = 70 + (id * 43 + 25) % 182;
            rgb[i + 2] = 70 + (id * 97 + 55) % 181;
            return;
        }
        case "ao":
        {
            rgb.fill(253 - 46 * buffer.occ[p], i, i + 3);
            return;
        }
        case "base":
        {
            rgb.set(base, i);
            return;
        }
    }
    if (material === 5)
    {
        rgb.set(base, i);
        return;
    }

    const diffuse = settings.diffuse ? positiveDot(x, y, z, lights.sun) : 0;
    const fill = settings.fill ? 1 - diffuse : 0;
    const edge = settings.rim ? positiveDot(x, y, z, rim) : 0;
    const power = settings.power + (material === 4 ? 15 : 0);
    const key = settings.specular ? positiveDot(x, y, z, lights.halfway) ** power * (material === 4 ? 104 : 49) : 0;
    const second = settings.sheen ? 70 * positiveDot(x, y, z, sheen) ** 21 : 0;
    const fresnel = settings.fresnel ? 38 * (1 - positiveDot(x, y, z, view)) ** 3 : 0;
    const occlusion = settings.occlusion ? 1 - 0.048 * buffer.occ[p] : 1;
    const factor = 0.62 + 0.44 * diffuse + (settings.fill ? 0.15 * z : 0) + 0.24 * edge;
    const cool = second + fresnel;
    rgb[i] = (base[0] * factor + key + 0.8 * cool + 4 * fill) * occlusion;
    rgb[i + 1] = (base[1] * factor + 0.98 * key + 0.86 * cool + 7 * fill) * occlusion;
    rgb[i + 2] = (base[2] * factor + 0.93 * key + cool + 11 * fill) * occlusion;
}

function resolve(samples, destination)
{
    let out = 0;
    for (let y = 0; y < height; y += 2)
    {
        for (let x = 0; x < width; x += 2)
        {
            const i = 3 * (y * width + x);
            const j = i + width * 3;
            for (let k = 0; k < 3; ++k)
            {
                const sum = samples[i + k] + samples[i + k + 3] + samples[j + k] + samples[j + k + 3];
                destination[out++] = (sum + 2) >> 2;
            }
            destination[out++] = 255;
        }
    }
}

export function createRenderer(canvas, buffer)
{
    const context = canvas.getContext("2d");
    const image = context.createImageData(width / 2, height / 2);
    const rgb = new Uint8ClampedArray(width * height * 3);
    return function render(settings)
    {
        if (buffer.softness !== settings.softness)
        {
            projectShadows(buffer, settings.softness);
        }
        const lights = lightVectors(settings.angle);
        const bg = settings.mode === "ao" ? [220,228,238] : [18,30,49];
        for (let p = 0; p < buffer.id.length; ++p)
        {
            const i = p * 3;
            if (settings.mode === "shadow")
            {
                const weight = Math.min(1, 1.4 * buffer.shadow[p]);
                rgb[i] = 240 - 215 * weight;
                rgb[i + 1] = 244 - 202 * weight;
                rgb[i + 2] = 250 - 185 * weight;
            }
            else if (buffer.id[p] >= 0)
            {
                shadeBody(rgb, p, buffer, settings, lights);
            }
            else if (settings.mode === "final")
            {
                const weight = settings.shadows ? Math.min(0.86, buffer.shadow[p]) : 0;
                rgb[i] = buffer.floor[i] - 121 * weight;
                rgb[i + 1] = buffer.floor[i + 1] - 111 * weight;
                rgb[i + 2] = buffer.floor[i + 2] - 91 * weight;
            }
            else
            {
                rgb[i] = bg[0];
                rgb[i + 1] = bg[1];
                rgb[i + 2] = bg[2];
            }
        }
        resolve(rgb, image.data);
        context.putImageData(image, 0, 0);
    };
}
