"use strict";

const grid = document.querySelector(".grid");
const cards = Array.from(grid.querySelectorAll(".card"));
const viewer = document.querySelector("dialog");
const input = document.querySelector("#search");
const images = document.querySelector("#images");
const keywords = document.querySelector("#keywords");
const art = viewer.querySelector(".art");
const picture = art.querySelector("img");
const feedback = viewer.querySelector("#message");
const language = document.querySelector("#language");
const edition = viewer.querySelector(".edition");
let chinese = false;
let matches = cards;
let current = null;

function normalize(text)
{
    return text.toLowerCase().replace(/[\s–-]+/g, " ").trim();
}

function filterCards()
{
    const query = normalize(input.value);
    matches = cards.filter(function (card)
    {
        card.hidden = !normalize(card.textContent).includes(query);
        return !card.hidden;
    });
    document.querySelector("#count").textContent = matches.length + (matches.length === 1 ? " card" : " cards");
    document.querySelector("#empty").hidden = matches.length > 0;
}

function setKeywords(enabled)
{
    grid.classList.toggle("words", enabled);
    images.setAttribute("aria-pressed", String(!enabled));
    keywords.setAttribute("aria-pressed", String(enabled));
    document.querySelector("#collection").scrollIntoView();
}

function switchLanguage()
{
    chinese = !chinese;
    document.documentElement.classList.toggle("chinese", chinese);
    language.title = chinese ? "Switch to English-first cards" : "Switch to Chinese-first cards";
    language.setAttribute("aria-label", language.title);
    for (const card of cards)
    {
        const poster = card.querySelector(".poster");
        if (chinese && !poster.hasAttribute("src"))
        {
            poster.src = poster.dataset.src;
        }
    }
    if (viewer.open)
    {
        showCard(current);
    }
}

function setZoom(zoomed)
{
    edition.setAttribute("aria-pressed", String(zoomed));
    edition.setAttribute("aria-label", zoomed ? "Show card and prompt" : "Enlarge card");
    viewer.scrollTop = 0;
}

function showCard(card)
{
    current = card;
    const poster = card.querySelector(".poster");
    const number = card.querySelector(".num").textContent;
    const title = card.querySelector(chinese ? "h2 .zh-title" : "h2 .en-title");
    viewer.querySelector("#viewer-title").textContent = title.textContent;
    viewer.querySelector("#viewer-title").lang = title.lang;
    viewer.querySelector("#position").textContent = "Card " + number + " / 20";
    viewer.querySelector("#text").replaceChildren(card.querySelector(".notes").cloneNode(true));
    viewer.querySelector(".source").href = card.querySelector(".source").href;
    viewer.querySelector("#prev").disabled = matches.length === 1;
    viewer.querySelector("#next").disabled = matches.length === 1;
    setZoom(false);
    edition.replaceChildren(card.querySelector(".sheet").cloneNode(true));
    viewer.classList.remove("failed");
    if (chinese)
    {
        art.href = card.querySelector(".open").href;
        picture.alt = poster.alt;
        art.style.background = 'center / cover url("' + poster.dataset.src + '")';
        picture.src = poster.dataset.src.replace("name=medium", "name=large");
    }
    viewer.querySelector("#copy").textContent = chinese ? "复制提示词" : "Copy prompt";
    feedback.textContent = "";
    if (!viewer.open)
    {
        viewer.querySelector("#close").before(language);
        viewer.showModal();
    }
    viewer.scrollTop = 0;
}

function step(delta)
{
    const index = matches.indexOf(current);
    showCard(matches[(index + delta + matches.length) % matches.length]);
}

async function copyPrompt()
{
    const prompt = viewer.querySelector(chinese ? ".example[lang=zh-Hans] .prompt" : ".example[lang=en] .prompt");
    try
    {
        await navigator.clipboard.writeText(prompt.textContent);
        feedback.textContent = chinese ? "提示词已复制。" : "Prompt copied.";
    }
    catch
    {
        window.getSelection().selectAllChildren(prompt);
        feedback.textContent = "Text selected. Use your device’s Copy command.";
    }
}

for (const card of cards)
{
    const poster = card.querySelector(".poster");
    poster.addEventListener("error", function ()
    {
        card.classList.add("failed");
    });
    card.querySelector(".open").addEventListener("click", function (event)
    {
        if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)
        {
            return;
        }
        event.preventDefault();
        showCard(card);
    });
}

picture.addEventListener("error", function ()
{
    if (picture.src.includes("name=large"))
    {
        picture.src = current.querySelector(".poster").src;
    }
    else
    {
        viewer.classList.add("failed");
    }
});

document.querySelector("blockquote a").addEventListener("click", function (event)
{
    event.preventDefault();
    input.value = "";
    filterCards();
    showCard(document.querySelector("#card-04"));
});

language.addEventListener("click", switchLanguage);
viewer.addEventListener("close", function ()
{
    document.querySelector(".tools .switch").before(language);
});
edition.addEventListener("click", function ()
{
    setZoom(edition.getAttribute("aria-pressed") !== "true");
});
edition.addEventListener("keydown", function (event)
{
    if (event.key === "Enter" || event.key === " ")
    {
        event.preventDefault();
        edition.click();
    }
});
input.addEventListener("input", filterCards);
document.querySelector("#clear").addEventListener("click", function ()
{
    input.value = "";
    filterCards();
    input.focus();
});
images.addEventListener("click", function ()
{
    setKeywords(false);
});
keywords.addEventListener("click", function ()
{
    setKeywords(true);
});
viewer.querySelector("#copy").addEventListener("click", copyPrompt);
viewer.querySelector("#prev").addEventListener("click", function ()
{
    step(-1);
});
viewer.querySelector("#next").addEventListener("click", function ()
{
    step(1);
});
viewer.querySelector("#close").addEventListener("click", function ()
{
    viewer.close();
});
viewer.addEventListener("keydown", function (event)
{
    if (event.key === "ArrowLeft")
    {
        step(-1);
    }
    if (event.key === "ArrowRight")
    {
        step(1);
    }
});
viewer.addEventListener("click", function (event)
{
    if (event.target === viewer)
    {
        viewer.close();
    }
});

filterCards();
document.documentElement.classList.add("enhanced");
document.querySelector(".tools").hidden = false;
