const audio = new Audio();
audio.preload = "metadata";

const elements = {
  folderInput: document.querySelector("#folder-input"),
  chooseFolder: document.querySelector("#choose-folder"),
  status: document.querySelector("#status"),
  playlist: document.querySelector("#playlist"),
  trackCount: document.querySelector("#track-count"),
  currentTitle: document.querySelector("#current-title"),
  currentDetail: document.querySelector("#current-detail"),
  albumArt: document.querySelector("#album-art"),
  playPause: document.querySelector("#play-pause"),
  previous: document.querySelector("#previous"),
  next: document.querySelector("#next"),
  shuffle: document.querySelector("#shuffle"),
  repeat: document.querySelector("#repeat"),
  repeatIndicator: document.querySelector("#repeat-indicator"),
  progress: document.querySelector("#progress"),
  currentTime: document.querySelector("#current-time"),
  duration: document.querySelector("#duration"),
  volume: document.querySelector("#volume"),
  volumeValue: document.querySelector("#volume-value"),
  trackControls: document.querySelectorAll("[data-requires-track]"),
};

let tracks = [];
let currentIndex = -1;
let shuffleEnabled = false;
let repeatMode = "off";

audio.volume = Number(elements.volume.value);

function titleFromFileName(fileName) {
  return fileName.replace(/\.mp3$/i, "");
}

function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = Math.floor(seconds % 60).toString().padStart(2, "0");
  return `${minutes}:${remainingSeconds}`;
}

function setStatus(message, isError = false) {
  elements.status.textContent = message;
  elements.status.classList.toggle("is-error", isError);
}

function setTrackControlsEnabled(enabled) {
  elements.trackControls.forEach((control) => {
    control.disabled = !enabled;
  });
  elements.progress.disabled = !enabled;
}

function relativeFolder(file) {
  const path = file.webkitRelativePath || "";
  const lastSlash = path.lastIndexOf("/");
  return lastSlash > 0 ? path.slice(0, lastSlash) : "MP3 file";
}

function resetPlayer() {
  audio.pause();
  audio.removeAttribute("src");
  audio.load();
  tracks.forEach((track) => URL.revokeObjectURL(track.url));
  tracks = [];
  currentIndex = -1;
  elements.currentTitle.textContent = "No song selected";
  elements.currentDetail.textContent = "Your selected MP3s will appear below.";
  elements.currentTime.textContent = "0:00";
  elements.duration.textContent = "0:00";
  elements.progress.value = "0";
  elements.progress.max = "100";
  setTrackControlsEnabled(false);
  renderPlaylist();
}

function renderPlaylist() {
  elements.playlist.replaceChildren();
  elements.trackCount.textContent = `${tracks.length} ${tracks.length === 1 ? "song" : "songs"}`;

  if (!tracks.length) {
    const emptyState = document.createElement("li");
    emptyState.className = "empty-state";
    emptyState.textContent = "Your MP3 files will show up here.";
    elements.playlist.append(emptyState);
    return;
  }

  tracks.forEach((track, index) => {
    const item = document.createElement("li");
    const button = document.createElement("button");
    const number = document.createElement("span");
    const info = document.createElement("span");
    const title = document.createElement("span");
    const path = document.createElement("span");

    button.className = "playlist-item";
    button.type = "button";
    button.classList.toggle("is-active", index === currentIndex);
    button.setAttribute("aria-label", `Play ${track.title}`);
    button.addEventListener("click", () => loadTrack(index, true));

    number.className = "track-number";
    number.textContent = String(index + 1).padStart(2, "0");
    info.className = "track-info";
    title.className = "playlist-title";
    title.textContent = track.title;
    path.className = "playlist-path";
    path.textContent = track.folder;

    info.append(title, path);
    button.append(number, info);
    item.append(button);
    elements.playlist.append(item);
  });
}

function updateNowPlaying() {
  const track = tracks[currentIndex];
  if (!track) return;
  elements.currentTitle.textContent = track.title;
  elements.currentDetail.textContent = track.folder;
  renderPlaylist();
}

async function loadTrack(index, shouldPlay) {
  if (index < 0 || index >= tracks.length) return false;

  currentIndex = index;
  const track = tracks[currentIndex];
  audio.src = track.url;
  audio.load();
  elements.progress.value = "0";
  elements.currentTime.textContent = "0:00";
  elements.duration.textContent = "0:00";
  updateNowPlaying();

  if (shouldPlay) {
    try {
      await audio.play();
      setStatus(`Playing ${track.title}`);
    } catch {
      setStatus("Playback was blocked. Tap the play button to start this song.", true);
      return false;
    }
  }
  return true;
}

async function togglePlayback() {
  if (!tracks.length) return;

  if (currentIndex === -1) {
    await loadTrack(0, true);
  } else if (audio.paused) {
    try {
      await audio.play();
    } catch {
      setStatus("Playback was blocked. Try tapping the song in the playlist.", true);
    }
  } else {
    audio.pause();
  }
}

function getNextIndex() {
  if (!tracks.length || currentIndex === -1) return -1;

  if (shuffleEnabled && tracks.length > 1) {
    let nextIndex = currentIndex;
    while (nextIndex === currentIndex) {
      nextIndex = Math.floor(Math.random() * tracks.length);
    }
    return nextIndex;
  }

  if (currentIndex < tracks.length - 1) return currentIndex + 1;
  return repeatMode === "all" ? 0 : -1;
}

async function playNext() {
  const nextIndex = getNextIndex();
  if (nextIndex === -1) {
    setStatus("End of playlist.");
    return false;
  }
  return loadTrack(nextIndex, true);
}

async function playPrevious() {
  if (!tracks.length || currentIndex === -1) return;
  if (audio.currentTime > 3) {
    audio.currentTime = 0;
    return;
  }

  let previousIndex = currentIndex - 1;
  if (previousIndex < 0) previousIndex = repeatMode === "all" ? tracks.length - 1 : 0;
  await loadTrack(previousIndex, true);
}

function updatePlayButton() {
  const isPlaying = !audio.paused;
  elements.playPause.textContent = isPlaying ? "⏸" : "▶";
  elements.playPause.setAttribute("aria-label", isPlaying ? "Pause" : "Play");
  elements.albumArt.classList.toggle("is-playing", isPlaying);
}

function updateRepeatButton() {
  const isActive = repeatMode !== "off";
  elements.repeat.classList.toggle("is-active", isActive);
  elements.repeat.setAttribute("aria-pressed", String(isActive));
  elements.repeat.setAttribute("aria-label", `Repeat ${repeatMode === "off" ? "off" : repeatMode}`);
  elements.repeatIndicator.textContent = repeatMode === "one" ? "1" : "";
}

function handleFolderSelection() {
  const selectedFiles = Array.from(elements.folderInput.files)
    .filter((file) => /\.mp3$/i.test(file.name))
    .sort((first, second) =>
      (first.webkitRelativePath || first.name).localeCompare(
        second.webkitRelativePath || second.name,
        undefined,
        { numeric: true, sensitivity: "base" }
      )
    );

  resetPlayer();

  if (!selectedFiles.length) {
    setStatus("No MP3 files were found in that folder. Choose another folder.", true);
    return;
  }

  tracks = selectedFiles.map((file) => ({
    title: titleFromFileName(file.name),
    folder: relativeFolder(file),
    url: URL.createObjectURL(file),
  }));

  setTrackControlsEnabled(true);
  loadTrack(0, false);
  setStatus(`${tracks.length} ${tracks.length === 1 ? "song is" : "songs are"} ready to play.`);
}

elements.chooseFolder.addEventListener("click", () => {
  // Resetting lets a user choose the same folder again after changing its contents.
  elements.folderInput.value = "";
  elements.folderInput.click();
});
elements.folderInput.addEventListener("change", handleFolderSelection);
elements.playPause.addEventListener("click", togglePlayback);
elements.previous.addEventListener("click", playPrevious);
elements.next.addEventListener("click", playNext);

elements.shuffle.addEventListener("click", () => {
  shuffleEnabled = !shuffleEnabled;
  elements.shuffle.classList.toggle("is-active", shuffleEnabled);
  elements.shuffle.setAttribute("aria-pressed", String(shuffleEnabled));
  elements.shuffle.setAttribute("aria-label", shuffleEnabled ? "Disable shuffle" : "Enable shuffle");
  setStatus(shuffleEnabled ? "Shuffle is on." : "Shuffle is off.");
});

elements.repeat.addEventListener("click", () => {
  repeatMode = repeatMode === "off" ? "all" : repeatMode === "all" ? "one" : "off";
  updateRepeatButton();
  setStatus(`Repeat ${repeatMode === "off" ? "is off" : `is set to ${repeatMode}`}.`);
});

elements.progress.addEventListener("input", () => {
  if (Number.isFinite(audio.duration)) {
    audio.currentTime = Number(elements.progress.value);
  }
});

elements.volume.addEventListener("input", () => {
  audio.volume = Number(elements.volume.value);
  elements.volumeValue.value = `${Math.round(audio.volume * 100)}%`;
  elements.volumeValue.textContent = elements.volumeValue.value;
});

audio.addEventListener("loadedmetadata", () => {
  elements.progress.max = String(audio.duration || 0);
  elements.duration.textContent = formatTime(audio.duration);
});

audio.addEventListener("timeupdate", () => {
  elements.progress.value = String(audio.currentTime || 0);
  elements.currentTime.textContent = formatTime(audio.currentTime);
});

audio.addEventListener("play", updatePlayButton);
audio.addEventListener("pause", updatePlayButton);

audio.addEventListener("ended", async () => {
  if (repeatMode === "one") {
    audio.currentTime = 0;
    try {
      await audio.play();
    } catch {
      setStatus("Playback could not continue. Tap play to retry.", true);
    }
    return;
  }
  await playNext();
});

audio.addEventListener("error", () => {
  setStatus("This MP3 could not be played. Try another file.", true);
});

window.addEventListener("beforeunload", () => {
  tracks.forEach((track) => URL.revokeObjectURL(track.url));
});

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("service-worker.js").catch(() => {
      // The app still works normally if service workers are unavailable.
    });
  });
}
