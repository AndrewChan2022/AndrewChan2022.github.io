import {loadBodies, buildScene} from "./scene.js";
import {createRenderer} from "./shading.js";

const lab = document.querySelector("#light-lab");
const controls = lab.querySelector("form");
const canvas = lab.querySelector("canvas");
const views = lab.querySelectorAll("[data-view]");
const sliders = controls.querySelectorAll("input[type=range]");
const effects = controls.querySelectorAll("input[type=checkbox]");
const note = lab.querySelector("figcaption");
let mode = "final";

function readControls()
{
    const settings = {mode};
    for (const field of sliders)
    {
        settings[field.name] = field.valueAsNumber;
        const value = field.name === "softness" ? field.valueAsNumber.toFixed(2) : field.value;
        field.labels[0].querySelector("output").value = value + field.dataset.unit;
    }
    for (const field of effects)
    {
        settings[field.name] = field.checked;
    }
    return settings;
}

async function start()
{
    const bodies = await loadBodies();
    const render = createRenderer(canvas, buildScene(bodies));
    let pending = false;

    function update(next)
    {
        mode = next;
        for (const button of views)
        {
            const active = button.dataset.view === mode;
            button.setAttribute("aria-pressed", String(active));
            if (active)
            {
                note.textContent = button.dataset.note;
                canvas.setAttribute("aria-label", button.textContent + ". " + button.dataset.note);
            }
        }
        if (!pending)
        {
            pending = true;
            requestAnimationFrame(() =>
            {
                render(readControls());
                pending = false;
            });
        }
    }

    for (const button of views)
    {
        button.addEventListener("click", () =>
        {
            update(button.dataset.view);
        });
    }
    controls.addEventListener("input", event =>
    {
        const shadowPreview = mode === "shadow" && event.target.name === "softness";
        update(shadowPreview ? "shadow" : "final");
    });
    controls.addEventListener("reset", () =>
    {
        update("final");
    });
    controls.addEventListener("submit", event =>
    {
        event.preventDefault();
    });
    update("final");
    lab.hidden = false;
    document.querySelector("#static-light").hidden = true;
}

start().catch(error =>
{
    lab.hidden = true;
    document.querySelector("#static-light").hidden = false;
    console.error(error);
});
