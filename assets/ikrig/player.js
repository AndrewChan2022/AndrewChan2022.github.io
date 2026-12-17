const movie = document.querySelector("#demo video");
const play = document.querySelector("#play");
const frame = document.querySelector("#frame");
const counter = document.querySelector("#demo output");
const rate = document.querySelector("#rate");
const choices = document.querySelectorAll(".clips button");
const chinese = document.documentElement.lang === "zh-Hans";
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const clips = {
    flair: {fps: 24, count: 24, speed: 0.5, image: "poster.jpg"},
    hip: {fps: 30, count: 463, speed: 1, image: "hip.jpg"}
};
let selected = choices[0].dataset.clip;
let pendingFrame = 0;
let resumeWhenVisible = false;

function displayFrame(index)
{
    frame.value = index;
    counter.textContent = index + " / " + frame.max;
}

function updatePlayback()
{
    if (movie.paused)
    {
        play.textContent = chinese ? "播放" : "Play";
    }
    else
    {
        play.textContent = chinese ? "暂停" : "Pause";
    }
}

function startPlayback()
{
    movie.play().catch(updatePlayback);
}

function togglePlayback()
{
    if (movie.paused)
    {
        startPlayback();
    }
    else
    {
        movie.pause();
    }
}

function seek(index)
{
    pendingFrame = index;
    if (movie.readyState >= 1)
    {
        movie.currentTime = (index + 0.1) / clips[selected].fps;
    }
    displayFrame(index);
}

function chooseClip(name, index, autoplay)
{
    movie.pause();
    resumeWhenVisible = false;
    const clip = clips[name];
    if (selected !== name)
    {
        selected = name;
        movie.poster = "/assets/ikrig/" + clip.image;
        movie.src = "/assets/ikrig/" + name + ".mp4";
        movie.load();
    }
    for (const button of choices)
    {
        button.setAttribute("aria-pressed", String(button.dataset.clip === name));
    }
    frame.max = clip.count - 1;
    rate.value = String(clip.speed);
    movie.playbackRate = clip.speed;
    seek(index);
    if (autoplay)
    {
        startPlayback();
    }
}

function trackFrame()
{
    if (!movie.paused && !movie.seeking)
    {
        const clip = clips[selected];
        displayFrame(Math.min(clip.count - 1, Math.floor(movie.currentTime * clip.fps)));
    }
    requestAnimationFrame(trackFrame);
}

movie.addEventListener("loadedmetadata", function ()
{
    movie.playbackRate = Number(rate.value);
    seek(pendingFrame);
});
movie.addEventListener("play", updatePlayback);
movie.addEventListener("pause", updatePlayback);
movie.addEventListener("click", togglePlayback);
play.addEventListener("click", togglePlayback);
frame.addEventListener("input", function ()
{
    movie.pause();
    seek(Number(frame.value));
});
rate.addEventListener("change", function ()
{
    movie.playbackRate = Number(rate.value);
});
for (const button of choices)
{
    button.addEventListener("click", function ()
    {
        chooseClip(button.dataset.clip, 0, !reduceMotion.matches);
    });
}
for (const link of document.querySelectorAll("[data-pose]"))
{
    link.addEventListener("click", function (event)
    {
        event.preventDefault();
        chooseClip(link.dataset.pose, Number(link.dataset.frame), false);
        document.querySelector("#demo").scrollIntoView({block: "start"});
        frame.focus({preventScroll: true});
    });
}
const observer = new IntersectionObserver(function (entries)
{
    if (!entries[0].isIntersecting && !movie.paused)
    {
        resumeWhenVisible = true;
        movie.pause();
    }
    else if (entries[0].isIntersecting && resumeWhenVisible)
    {
        resumeWhenVisible = false;
        startPlayback();
    }
});
movie.controls = false;
movie.muted = true;
document.querySelector(".transport").hidden = false;
chooseClip(selected, 0, !reduceMotion.matches);
observer.observe(movie);
trackFrame();
