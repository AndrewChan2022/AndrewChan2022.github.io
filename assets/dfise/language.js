// Keep the current section when following the static translation link.
const translation = document.querySelector(".languages a:not([aria-current])");
const sections = document.querySelectorAll(".prose section");
const targetPage = translation.href;

function syncTranslationLink()
{
    let fragment = "";
    for (const section of sections)
    {
        if (section.getBoundingClientRect().top > 120)
        {
            break;
        }
        fragment = "#" + section.id;
    }
    translation.href = targetPage + fragment;
}

syncTranslationLink();
window.addEventListener("scroll", syncTranslationLink, {passive: true});
window.addEventListener("pageshow", syncTranslationLink);
