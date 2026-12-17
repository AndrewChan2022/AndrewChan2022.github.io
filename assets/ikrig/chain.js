const position = document.querySelector("#position");
const targets = document.querySelectorAll(".samples button");
const midpoint = 0.46572444;

function showSample()
{
    const u = Number(position.value);
    const first = u <= midpoint;
    const weight = first ? u / midpoint : (u - midpoint) / (1 - midpoint);
    const from = first ? "Spine" : "Spine1";
    const to = first ? "Spine1" : "Spine2";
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
