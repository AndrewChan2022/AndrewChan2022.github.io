async function loadPageViews(endpoint, path)
{
    const url = new URL(`/counter/${encodeURIComponent(path)}.json`, endpoint);
    const response = await fetch(url, { credentials: "omit" });
    // GoatCounter returns a JSON zero with HTTP 404 until the first visit.
    if (!response.ok && response.status !== 404)
    {
        return null;
    }

    const { count } = await response.json();
    // GoatCounter sends a formatted integer, including thousands separators.
    const digits = String(count).replace(/[,\s.]/g, "");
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

function addSiteStats(credit, endpoint)
{
    const total = document.createElement("span");
    const link = document.createElement("a");
    link.href = new URL("/", endpoint).href;
    link.textContent = "GoatCounter";
    credit.append(document.createElement("br"), total, "Stats by ", link);
    return total;
}

async function updatePageViews()
{
    const element = document.querySelector(".page-views");
    const tracker = document.querySelector("script[data-goatcounter]");
    if (!tracker)
    {
        return;
    }

    const endpoint = tracker.dataset.goatcounter;
    const { path } = JSON.parse(tracker.dataset.goatcounterSettings);
    const credit = path === "/" && document.querySelector("footer small");
    if (!element && !credit)
    {
        return;
    }

    const total = credit && addSiteStats(credit, endpoint);
    try
    {
        const count = await loadPageViews(endpoint, total ? "TOTAL" : path);
        if (count === null)
        {
            return;
        }
        if (total)
        {
            const unit = count === 1 ? "site view" : "site views";
            total.textContent = `${count.toLocaleString("en")} ${unit} · `;
        }
        else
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
