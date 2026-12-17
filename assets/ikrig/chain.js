const position = document.querySelector("#position");
const targets = document.querySelectorAll(".samples button");
const midpoint = 0.46572444;

function sourceInterval(u)
{
    const first = u <= midpoint;
    const weight = first ? u / midpoint : (u - midpoint) / (1 - midpoint);
    return {start: first ? 0 : 1, weight};
}

function showSample()
{
    const u = Number(position.value);
    const {start, weight} = sourceInterval(u);
    const from = start === 0 ? "Spine" : "Spine1";
    const to = start === 0 ? "Spine1" : "Spine2";
    for (const marker of document.querySelectorAll(".rail b"))
    {
        marker.style.left = (100 * u) + "%";
    }
    for (const button of targets)
    {
        button.setAttribute("aria-pressed", String(Math.abs(Number(button.dataset.value) - u) < 0.000001));
    }
    document.querySelector("#chains output").textContent =
        "u = " + u.toFixed(3) + "  ·  " + from + " " + (100 - weight * 100).toFixed(1) +
        "%  +  " + to + " " + (weight * 100).toFixed(1) + "%";
}

for (const button of targets)
{
    button.addEventListener("click", function ()
    {
        position.value = button.dataset.value;
        showSample();
    });
}
position.addEventListener("input", showSample);
showSample();

const bend = document.querySelector("#bend");
const bendAngle = document.querySelector("#bend-angle");
const sourcePositions = [0, midpoint, 1];
const targetPositions = Array.from(targets, button => Number(button.dataset.value));

// For this single-axis example a quaternion needs just its sine and cosine
// components. Both angles are in [0, 45] degrees, so the dot product is positive.
function sampleAngle(u, angles)
{
    const {start, weight} = sourceInterval(u);
    const a = angles[start] * Math.PI / 360;
    const b = angles[start + 1] * Math.PI / 360;
    const x = (1 - weight) * Math.sin(a) + weight * Math.sin(b);
    const w = (1 - weight) * Math.cos(a) + weight * Math.cos(b);
    // atan2 is unchanged by normalizing the blended quaternion.
    return 360 * Math.atan2(x, w) / Math.PI;
}

function jointPositions(params, angles)
{
    const joints = [{x: 0, y: 0}];
    for (let i = 1; i < params.length; ++i)
    {
        const length = 192 * (params[i] - params[i - 1]);
        const parent = joints[i - 1];
        const direction = angles[i - 1] * Math.PI / 180;
        joints.push({
            x: parent.x + length * Math.sin(direction),
            y: parent.y - length * Math.cos(direction)
        });
    }
    return joints;
}

function drawChain(group, joints, angles)
{
    const points = joints.map(joint => joint.x + "," + joint.y).join(" ");
    let drawing = `<polyline points="${points}" fill="none" stroke="currentColor" stroke-width="4"/>`;
    for (const [i, joint] of joints.entries())
    {
        const {x, y} = joint;
        drawing += `
            <path d="M-28 ${y} H${x - 16}" stroke="#bbc5d9"/>
            <text x="-32" y="${y + 5}" text-anchor="end">${angles[i].toFixed(1)}°</text>
            <g transform="translate(${x} ${y}) rotate(${angles[i]})">
                <path d="M-12 0H12" stroke="currentColor" stroke-linecap="round" stroke-width="3"/>
                <circle r="4.5" fill="white" stroke="currentColor" stroke-width="2.5"/>
            </g>`;
    }
    group.innerHTML = drawing;
}

function showBend()
{
    const sourceAngles = [0, bendAngle.valueAsNumber, 45];
    const targetAngles = targetPositions.map(u => sampleAngle(u, sourceAngles));
    drawChain(bend.querySelector("g.source"), jointPositions(sourcePositions, sourceAngles), sourceAngles);
    drawChain(bend.querySelector("g.target"), jointPositions(targetPositions, targetAngles), targetAngles);
    bend.querySelector("output").textContent = bendAngle.value + "°";
    const labels = bend.querySelectorAll("strong");
    const sourceText = sourceAngles.join("°, ") + "°";
    const targetText = targetAngles.map(angle => angle.toFixed(1)).join("°, ") + "°";
    bend.querySelector("desc").textContent =
        labels[0].textContent + " — " + sourceText + ". " + labels[1].textContent + " — " + targetText;
}

bendAngle.addEventListener("input", showBend);
showBend();
bend.hidden = false;
