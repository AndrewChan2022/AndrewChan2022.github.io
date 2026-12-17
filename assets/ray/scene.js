// The blue robot in Hip-hop frame 76. Each row follows the C++ Body layout.
export async function loadBodies()
{
    const response = await fetch(new URL("hip-76.json", import.meta.url));
    if (!response.ok)
    {
        throw new Error("Could not load the robot pose");
    }
    const rows = await response.json();
    return rows.map(row =>
    {
        return {
            center: row.slice(0, 3),
            axes: [row.slice(3, 6), row.slice(6, 9), row.slice(9, 12)],
            radii: row.slice(12, 15),
            material: row[15]
        };
    });
}

export function unit(v)
{
    const length = Math.hypot(...v);
    return [v[0] / length, v[1] / length, v[2] / length];
}

export function dot(a, b)
{
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

export function smooth(a, b, value)
{
    const x = Math.max(0, Math.min(1, (value - a) / (b - a)));
    return x * x * (3 - 2 * x);
}

// Crop the source half of the 640 × 550 camera. Keep the original 2× sampling.
export const width = 720;
export const height = 1000;
const scale = 238 * 2;
const x0 = (320 - 83) * 2 + 0.465 * scale;
const y0 = (550 * 0.871 - 24) * 2;
const ground = -0.012;
const right = [-0.93633, -0.35112, 0];
export const view = unit([-0.35112, 0.93633, 0.225]);
const up = unit([-view[2] * right[1], view[2] * right[0], view[0] * right[1] - view[1] * right[0]]);

function bounds(center, rx, ry)
{
    const x = x0 + dot(center, right) * scale;
    const y = y0 - dot(center, up) * scale;
    return [
        Math.max(0, Math.floor(x - rx)), Math.min(width, Math.ceil(x + rx)),
        Math.max(0, Math.floor(y - ry)), Math.min(height, Math.ceil(y + ry))
    ];
}

function castBody(buffer, body, id)
{
    const {center, axes, radii} = body;
    const inverse = [];
    const d = [];
    const dx = [];
    const dy = [];
    const origin = [];
    // In sphere space, neighboring ray origins differ by a constant step.
    for (let k = 0; k < 3; ++k)
    {
        const [x, y, z] = axes[k];
        const r = radii[k];
        const axis = [x / r, y / r, z / r];
        inverse.push(axis);
        d.push(dot(axis, view));
        dx.push(dot(axis, right) / scale);
        dy.push(-dot(axis, up) / scale);
        origin.push((0.5 - x0) * dx[k] + (0.5 - y0) * dy[k] - dot(axis, center));
    }
    const a = dot(d, d);
    const radius = Math.max(...radii) * scale + 1;
    const [xMin, xMax, yMin, yMax] = bounds(center, radius, radius);
    for (let y = yMin; y < yMax; ++y)
    {
        for (let x = xMin; x < xMax; ++x)
        {
            const ox = origin[0] + x * dx[0] + y * dy[0];
            const oy = origin[1] + x * dx[1] + y * dy[1];
            const oz = origin[2] + x * dx[2] + y * dy[2];
            const b = ox * d[0] + oy * d[1] + oz * d[2];
            const disc = b * b - a * (ox * ox + oy * oy + oz * oz - 1);
            if (disc <= 0)
            {
                continue;
            }
            const p = y * width + x;
            const t = (Math.sqrt(disc) - b) / a;
            if (t <= buffer.depth[p])
            {
                continue;
            }
            buffer.depth[p] = t;
            buffer.id[p] = id;
            const hitX = ox + t * d[0];
            const hitY = oy + t * d[1];
            const hitZ = oz + t * d[2];
            let lengthSquared = 0;
            for (let k = 0; k < 3; ++k)
            {
                const n = inverse[0][k] * hitX + inverse[1][k] * hitY + inverse[2][k] * hitZ;
                buffer.normal[3 * p + k] = n;
                lengthSquared += n * n;
            }
            const length = Math.sqrt(lengthSquared);
            for (let k = 0; k < 3; ++k)
            {
                buffer.normal[3 * p + k] /= length;
            }
        }
    }
}

function occlusion(buffer, p)
{
    let occ = 0;
    for (let dy = -1; dy <= 1; ++dy)
    {
        for (let dx = -1; dx <= 1; ++dx)
        {
            const neighbor = p + 14 * (dy * width + dx);
            if (buffer.id[neighbor] >= 0 && buffer.id[neighbor] !== buffer.id[p])
            {
                const f = buffer.depth[neighbor] - buffer.depth[p];
                occ += smooth(0, 0.06, f) * (1 - smooth(0.12, 0.32, f));
            }
        }
    }
    return occ;
}

function floorGrid(buffer)
{
    for (let y = 0; y < height; ++y)
    {
        const v = (y0 - y - 0.5) / scale;
        const t = (ground - up[2] * v) / view[2];
        const distance = (48 + y) / 1100;
        const fade = smooth(0.4, 0.91, distance);
        for (let x = 0; x < width; ++x)
        {
            const p = y * width + x;
            const u = (x + 0.5 - x0) / scale;
            const fx = u * right[0] + v * up[0] + t * view[0];
            const fy = u * right[1] + v * up[1] + t * view[1];
            buffer.floorX[p] = fx;
            buffer.floorY[p] = fy;
            const lineX = Math.abs(fx - 0.4 * Math.round(fx / 0.4));
            const lineY = Math.abs(fy - 0.4 * Math.round(fy / 0.4));
            const grid = (1 - smooth(0.0005, 0.0045, Math.min(lineX, lineY * 0.4))) * fade;
            buffer.floor[3 * p] = 236 + 7 * (1 - distance) - 27 * grid;
            buffer.floor[3 * p + 1] = 240 + 6 * (1 - distance) - 23 * grid;
            buffer.floor[3 * p + 2] = 246 + 5 * (1 - distance) - 17 * grid;
        }
    }
}

export function projectShadows(buffer, softness)
{
    buffer.shadow.fill(0);
    for (const {center} of buffer.bodies)
    {
        const h = Math.max(0, center[2] - ground);
        const foot = [center[0] - 0.17 * h, center[1] - 0.17 * h, center[2] - h];
        const spread = (0.098 + 0.36 * h) * softness;
        const radius = spread * scale;
        const [xMin, xMax, yMin, yMax] = bounds(foot, radius * 2.3, radius * 0.52);
        const inverse = 1 / (spread * spread);
        const weight = Math.min(0.29, 0.0017 * inverse);
        for (let y = yMin; y < yMax; ++y)
        {
            for (let x = xMin; x < xMax; ++x)
            {
                const p = y * width + x;
                const dx = buffer.floorX[p] - foot[0];
                const dy = buffer.floorY[p] - foot[1];
                const f = Math.max(0, 1 - 0.2 * (dx * dx + dy * dy) * inverse);
                buffer.shadow[p] += weight * f * f * f * f;
            }
        }
    }
    buffer.softness = softness;
}

export function buildScene(bodies)
{
    const count = width * height;
    const buffer = {
        bodies,
        id: new Int16Array(count).fill(-1),
        depth: new Float32Array(count).fill(-100),
        normal: new Float32Array(3 * count),
        occ: new Float32Array(count),
        floorX: new Float32Array(count),
        floorY: new Float32Array(count),
        floor: new Float32Array(3 * count),
        shadow: new Float32Array(count)
    };
    for (const [index, body] of bodies.entries())
    {
        castBody(buffer, body, index);
    }
    for (let p = 0; p < count; ++p)
    {
        if (buffer.id[p] >= 0)
        {
            buffer.occ[p] = occlusion(buffer, p);
        }
    }
    floorGrid(buffer);
    return buffer;
}
