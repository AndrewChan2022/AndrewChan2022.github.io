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

function showCard(card)
{
    current = card;
    const poster = card.querySelector(".poster");
    const number = card.querySelector(".num").textContent;
    viewer.querySelector("#viewer-title").textContent = card.querySelector("h2").lastChild.textContent;
    viewer.querySelector("#position").textContent = "Card " + number + " / 20";
    viewer.querySelector("#text").replaceChildren(card.querySelector(".notes").cloneNode(true));
    viewer.querySelector(".source").href = card.querySelector(".source").href;
    viewer.querySelector("#prev").disabled = matches.length === 1;
    viewer.querySelector("#next").disabled = matches.length === 1;
    art.href = card.querySelector(".open").href;
    art.hidden = false;
    picture.alt = poster.alt;
    picture.src = poster.src.replace("name=medium", "name=large");
    feedback.textContent = "";
    if (!viewer.open)
    {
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
    const prompt = viewer.querySelector(".prompt");
    try
    {
        await navigator.clipboard.writeText(prompt.textContent);
        feedback.textContent = "Prompt copied.";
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
    if (poster.complete && !poster.naturalWidth)
    {
        card.classList.add("failed");
    }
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
        art.hidden = true;
    }
});

document.querySelector("blockquote a").addEventListener("click", function (event)
{
    event.preventDefault();
    input.value = "";
    filterCards();
    showCard(document.querySelector("#card-04"));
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
