async function loadPageViews(tracker)
{
    // Use the same canonical path for counting and display, including /zh/.
    const settings = JSON.parse(tracker.dataset.goatcounterSettings);
    const path = encodeURIComponent(settings.path);
    const url = new URL(`/counter/${path}.json`, tracker.dataset.goatcounter);
    const response = await fetch(url, { credentials: "omit" });
    if (!response.ok)
    {
        return null;
    }

    const { count } = await response.json();
    // GoatCounter sends a formatted integer, including thousands separators.
    const digits = String(count).replace(/[,\s.\u2009\u202f]/g, "");
    if (!/^\d+$/.test(digits) || !Number.isSafeInteger(Number(digits)))
    {
        return null;
    }
    return Number(digits);
}

function showPageViews(element, count)
{
    const chinese = document.documentElement.lang.startsWith("zh");
    const locale = chinese ? "zh-CN" : "en";
    const unit = chinese ? "次阅读" : (count === 1 ? "view" : "views");
    const label = `${count.toLocaleString(locale)} ${unit}`;
    const number = count.toLocaleString(locale, { notation: "compact" });
    element.title = label;
    element.querySelector("span").textContent = count < 10000 ? label : `${number} ${unit}`;
    element.hidden = false;
}

async function updatePageViews()
{
    const element = document.querySelector(".page-views");
    const tracker = document.querySelector("script[data-goatcounter]");
    if (!element || !tracker)
    {
        return;
    }

    try
    {
        const count = await loadPageViews(tracker);
        if (count !== null)
        {
            showPageViews(element, count);
        }
    }
    catch
    {
        // Leave the count hidden if a blocker or network failure prevents a response.
    }
}

updatePageViews();
