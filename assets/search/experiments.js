"use strict";

function quantity(number)
{
    if (number < 1e12)
    {
        return document.createTextNode(number.toLocaleString("en-US"));
    }

    const [base, power] = number.toExponential(2).split("e");
    const result = document.createElement("span");
    const exponent = document.createElement("sup");
    exponent.textContent = String(Number(power));
    if (Number(base) !== 1)
    {
        result.append(Number(base) + " × ");
    }
    result.append("10", exponent);
    return result;
}

function comparePaths()
{
    const depth = document.getElementById("depth").valueAsNumber;
    const width = document.getElementById("width").valueAsNumber;
    const full = 10 ** depth;
    const kept = width ** depth;
    document.getElementById("depth-value").value = depth;
    document.getElementById("width-value").value = width;
    document.getElementById("full").replaceChildren(quantity(full));
    document.getElementById("kept").replaceChildren(quantity(kept));

    const summary = document.getElementById("search-summary");
    const chinese = document.documentElement.lang === "zh-Hans";
    if (width === 10)
    {
        summary.textContent = chinese
            ? "每一步都保留全部 10 个选项，搜索树的路径数不变。"
            : "Keeping all ten choices leaves the full tree intact.";
    }
    else
    {
        const ratio = Number((full / kept).toPrecision(3));
        if (chinese)
        {
            summary.replaceChildren("完整搜索树的路径数约为筛选后的 ", quantity(ratio), " 倍。");
        }
        else
        {
            summary.replaceChildren("The full tree has about ", quantity(ratio), " times as many paths.");
        }
    }
}

function displayProbability(id, probability)
{
    const percent = probability * 100;
    let label = percent.toFixed(1) + "%";
    if (percent > 0 && percent < 0.1)
    {
        label = "<0.1%";
    }
    if (percent > 99.9 && percent < 100)
    {
        label = ">99.9%";
    }
    document.getElementById(id).textContent = label;
    document.getElementById(id + "-bar").style.width = percent + "%";
}

function compareRetries()
{
    const steps = document.getElementById("steps").valueAsNumber;
    const accuracy = document.getElementById("accuracy").valueAsNumber;
    const p = accuracy / 100;
    document.getElementById("steps-value").value = steps;
    document.getElementById("accuracy-value").value = accuracy.toFixed(1) + "%";
    displayProbability("once", p ** steps);
    displayProbability("retry", (1 - (1 - p) ** 2) ** steps);
}

function connectExperiment(id, render)
{
    const controls = document.querySelector("#" + id + " .controls");
    controls.addEventListener("input", render);
    render();
    controls.hidden = false;
}

connectExperiment("branching", comparePaths);
connectExperiment("reliability", compareRetries);
