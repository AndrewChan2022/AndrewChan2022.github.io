const chinese = document.documentElement.lang === "zh-Hans";
const copyLabel = chinese ? "复制代码" : "Copy code";

function addExampleTools(figure)
{
    const code = figure.querySelector("pre code");
    const tools = document.createElement("div");
    tools.className = "example-tools";
    tools.textContent = "C++";
    const copy = document.createElement("button");
    copy.type = "button";
    copy.textContent = copyLabel;
    copy.setAttribute("aria-live", "polite");
    let resetTimer;

    copy.addEventListener("click", async function ()
    {
        clearTimeout(resetTimer);
        try
        {
            await navigator.clipboard.writeText(code.textContent.trimEnd());
            copy.textContent = chinese ? "已复制" : "Copied";
        }
        catch
        {
            const range = document.createRange();
            range.selectNodeContents(code);
            const selection = window.getSelection();
            selection.removeAllRanges();
            selection.addRange(range);
            copy.textContent = chinese ? "已选中，请手动复制" : "Selected for manual copy";
        }
        resetTimer = setTimeout(function ()
        {
            copy.textContent = copyLabel;
        }, 2400);
    });
    tools.append(copy);
    figure.prepend(tools);
}

for (const figure of document.querySelectorAll("figure.highlight"))
{
    addExampleTools(figure);
}
