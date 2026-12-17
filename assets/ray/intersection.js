const lab = document.querySelector("#ray-cut");
const svg = lab.querySelector("svg");
const slider = lab.querySelector("input");
const zh = document.documentElement.lang === "zh-Hans";
const angle = -26 * Math.PI / 180;
const c = Math.cos(angle);
const s = Math.sin(angle);
const a = 110;
const b = 55;
const extent = Math.hypot(a * s, b * c);

function toCircle(x, y)
{
    return [(x * c + y * s) / a, (y * c - x * s) / b];
}

function line(element, start, end)
{
    element.setAttribute("x1", start[0]);
    element.setAttribute("y1", start[1]);
    element.setAttribute("x2", end[0]);
    element.setAttribute("y2", end[1]);
}

function point(element, [x, y])
{
    element.setAttribute("cx", x);
    element.setAttribute("cy", y);
}

function draw()
{
    const y = -extent * slider.valueAsNumber / 100;
    const [ox, oy] = toCircle(0, y);
    const [dx, dy] = toCircle(100, 0);
    const aa = dx * dx + dy * dy;
    const bb = ox * dx + oy * dy;
    const disc = bb * bb - aa * (ox * ox + oy * oy - 1);
    const tangent = Math.abs(disc) < 1e-8;
    const hit = disc > 0 && !tangent;
    const root = Math.sqrt(Math.max(disc, 0));
    const near = (-bb + root) / aa;
    const far = (-bb - root) / aa;
    const [world, sphere] = lab.querySelectorAll(".ray-line");
    function worldPoint(t)
    {
        return [160 + 100 * t, 134 + y];
    }

    function spherePoint(t)
    {
        return [480 + 84 * (ox + dx * t), 134 + 84 * (oy + dy * t)];
    }

    line(world.querySelector(".beam"), worldPoint(-1.38), worldPoint(1.38));

    // Keep the transformed ray in the right panel as it moves past tangency.
    const center = -bb / aa;
    const half = (121 - 84 * Math.abs(slider.valueAsNumber / 100 * dy / Math.sqrt(aa))) /
        (84 * dx / Math.sqrt(aa));
    const span = Math.min(1.28, half) / Math.sqrt(aa);
    line(sphere.querySelector(".beam"), spherePoint(center - span), spherePoint(center + span));

    const nx = ox + dx * near;
    const ny = oy + dy * near;
    const wx = nx * c / a - ny * s / b;
    const wy = nx * s / a + ny * c / b;
    for (const group of [world, sphere])
    {
        const project = group === world ? worldPoint : spherePoint;
        const start = project(near);
        const normal = group === world ? [wx, wy] : [nx, ny];
        const length = 34 / Math.hypot(...normal);
        const end = [start[0] + normal[0] * length, start[1] + normal[1] * length];
        group.querySelector(".contacts").style.display = hit || tangent ? "" : "none";
        point(group.querySelector(".far"), project(far));
        point(group.querySelector(".near"), start);
        line(group.querySelector(".normal"), start, end);
    }
    let message = zh ? "未命中" : "Miss";
    if (tangent)
    {
        message = zh ? "相切 · 渲染器跳过" : "Tangent · skipped";
    }
    else if (hit)
    {
        message = (zh ? "两个交点" : "Two hits") + "  ·  t = " + far.toFixed(2) + ", " + near.toFixed(2);
    }
    lab.querySelector("output").value = message;
}

function drag(event)
{
    const bounds = svg.getBoundingClientRect();
    const y = (event.clientY - bounds.top) / bounds.height * 268;
    slider.value = Math.round(100 * (134 - y) / extent);
    draw();
}

svg.addEventListener("pointerdown", event =>
{
    if (event.clientX <= svg.getBoundingClientRect().left + svg.getBoundingClientRect().width / 2)
    {
        svg.setPointerCapture(event.pointerId);
        drag(event);
    }
});
svg.addEventListener("pointermove", event =>
{
    if (svg.hasPointerCapture(event.pointerId))
    {
        drag(event);
    }
});
slider.addEventListener("input", draw);
lab.querySelector(".reset").addEventListener("click", () =>
{
    slider.value = slider.defaultValue;
    draw();
});
draw();
lab.hidden = false;
