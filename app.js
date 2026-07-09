const audio = new Audio();
audio.preload = "metadata";

const elements = {
  folderInput: document.querySelector("#folder-input"),
  fileInput: document.querySelector("#file-input"),
  chooseFolder: document.querySelector("#choose-folder"),
  chooseFiles: document.querySelector("#choose-files"),
  libraryPicker: document.querySelector("#library-picker"),
  status: document.querySelector("#status"),
  playlist: document.querySelector("#playlist"),
  trackCount: document.querySelector("#track-count"),
  search: document.querySelector("#search"),
  clearLibrary: document.querySelector("#clear-library"),
  currentTitle: document.querySelector("#current-title"),
  currentDetail: document.querySelector("#current-detail"),
  albumArt: document.querySelector("#album-art"),
  playPause: document.querySelector("#play-pause"),
  previous: document.querySelector("#previous"),
  next: document.querySelector("#next"),
  shuffle: document.querySelector("#shuffle"),
  repeat: document.querySelector("#repeat"),
  repeatIndicator: document.querySelector("#repeat-indicator"),
  tuningToggle: document.querySelector("#tuning-toggle"),
  tuningState: document.querySelector("#tuning-state"),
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
let tuning528Enabled = false;
let filterQuery = "";

const SETTINGS_KEY = "pocket-playlist-settings";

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
  // Seeking is enabled once the selected track's duration is known.
  elements.progress.disabled = true;
  elements.search.disabled = !enabled;
  elements.clearLibrary.disabled = !enabled;
}

function relativeFolder(file) {
  const path = file.webkitRelativePath || "";
  const lastSlash = path.lastIndexOf("/");
  return lastSlash > 0 ? path.slice(0, lastSlash) : "Selected files";
}

function resetPlayer() {
  audio.pause();
  audio.removeAttribute("src");
  audio.load();
  tracks.forEach((track) => URL.revokeObjectURL(track.url));
  tracks = [];
  currentIndex = -1;
  elements.currentTitle.textContent = "No song selected";
  elements.currentTitle.title = "No song selected";
  elements.currentDetail.textContent = "Your selected MP3s will appear below.";
  elements.currentTime.textContent = "0:00";
  elements.duration.textContent = "0:00";
  elements.progress.value = "0";
  elements.progress.max = "100";
  filterQuery = "";
  elements.search.value = "";
  setTrackControlsEnabled(false);
  if ("mediaSession" in navigator) navigator.mediaSession.metadata = null;
  renderPlaylist();
}

function renderPlaylist() {
  elements.playlist.replaceChildren();
  const visibleTracks = tracks
    .map((track, index) => ({ track, index }))
    .filter(({ track }) => {
      if (!filterQuery) return true;
      return `${track.title} ${track.folder}`.toLocaleLowerCase().includes(filterQuery);
    });
  const songLabel = `${tracks.length} ${tracks.length === 1 ? "song" : "songs"}`;
  elements.trackCount.textContent = filterQuery ? `${visibleTracks.length} of ${songLabel}` : songLabel;

  if (!tracks.length) {
    const emptyState = document.createElement("li");
    emptyState.className = "empty-state";
    emptyState.textContent = "Your MP3 files will show up here.";
    elements.playlist.append(emptyState);
    return;
  }

  if (!visibleTracks.length) {
    const emptyState = document.createElement("li");
    emptyState.className = "empty-state";
    emptyState.textContent = `No songs match “${elements.search.value.trim()}”.`;
    elements.playlist.append(emptyState);
    return;
  }

  visibleTracks.forEach(({ track, index }) => {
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
    if (index === currentIndex) button.setAttribute("aria-current", "true");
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
  elements.currentTitle.title = track.title;
  elements.currentDetail.textContent = track.folder;

  if ("mediaSession" in navigator && "MediaMetadata" in window) {
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: track.title,
        artist: "Pocket Playlist",
        album: track.folder,
        artwork: [{ src: new URL("icon.svg", window.location.href).href, type: "image/svg+xml" }],
      });
    } catch {
      // Metadata artwork support varies; playback should not depend on it.
    }
  }
  renderPlaylist();
}

async function loadTrack(index, shouldPlay) {
  if (index < 0 || index >= tracks.length) return false;

  currentIndex = index;
  const track = tracks[currentIndex];
  audio.src = track.url;
  audio.load();
  elements.progress.disabled = true;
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
  if ("mediaSession" in navigator) {
    navigator.mediaSession.playbackState = isPlaying ? "playing" : "paused";
  }
}

function updateShuffleButton() {
  elements.shuffle.classList.toggle("is-active", shuffleEnabled);
  elements.shuffle.setAttribute("aria-pressed", String(shuffleEnabled));
  elements.shuffle.setAttribute("aria-label", shuffleEnabled ? "Disable shuffle" : "Enable shuffle");
}

function updateRepeatButton() {
  const isActive = repeatMode !== "off";
  elements.repeat.classList.toggle("is-active", isActive);
  elements.repeat.setAttribute("aria-pressed", String(isActive));
  elements.repeat.setAttribute("aria-label", `Repeat ${repeatMode === "off" ? "off" : repeatMode}`);
  elements.repeatIndicator.textContent = repeatMode === "one" ? "1" : "";
}

function updateTuning() {
  // 528 / 440 retunes standard A4 audio by one fifth (1.2x).
  // Native audio does not provide a tempo-preserving pitch shifter.
  const playbackRate = tuning528Enabled ? 528 / 440 : 1;
  audio.defaultPlaybackRate = playbackRate;
  audio.playbackRate = playbackRate;
  audio.preservesPitch = !tuning528Enabled;
  audio.webkitPreservesPitch = !tuning528Enabled;

  elements.tuningToggle.classList.toggle("is-active", tuning528Enabled);
  elements.tuningToggle.setAttribute("aria-pressed", String(tuning528Enabled));
  elements.tuningState.textContent = tuning528Enabled ? "A4 = 528 Hz · +20% speed" : "Standard 440 Hz";
}

function saveSettings() {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({
      volume: audio.volume,
      shuffleEnabled,
      repeatMode,
      tuning528Enabled,
    }));
  } catch {
    // Private browsing modes may prevent local storage; playback still works.
  }
}

function restoreSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}");
    if (Number.isFinite(saved.volume)) audio.volume = Math.min(1, Math.max(0, saved.volume));
    shuffleEnabled = Boolean(saved.shuffleEnabled);
    repeatMode = ["off", "all", "one"].includes(saved.repeatMode) ? saved.repeatMode : "off";
    tuning528Enabled = Boolean(saved.tuning528Enabled);
  } catch {
    // Ignore malformed or unavailable saved settings.
  }

  elements.volume.value = String(audio.volume);
  elements.volumeValue.value = `${Math.round(audio.volume * 100)}%`;
  elements.volumeValue.textContent = elements.volumeValue.value;
  updateShuffleButton();
  updateRepeatButton();
  updateTuning();
}

function loadFiles(fileList) {
  const selectedFiles = Array.from(fileList)
    .filter((file) => /\.mp3$/i.test(file.name))
    .sort((first, second) =>
      (first.webkitRelativePath || first.name).localeCompare(
        second.webkitRelativePath || second.name,
        undefined,
        { numeric: true, sensitivity: "base" }
      )
    );

  if (!selectedFiles.length) {
    setStatus("No MP3 files were found. Choose a folder or select MP3 files.", true);
    return;
  }

  resetPlayer();

  tracks = selectedFiles.map((file) => ({
    title: titleFromFileName(file.name),
    folder: relativeFolder(file),
    url: URL.createObjectURL(file),
  }));

  setTrackControlsEnabled(true);
  loadTrack(0, false);
  setStatus(`${tracks.length} ${tracks.length === 1 ? "song is" : "songs are"} ready to play.`);
}

function openFilePicker(input) {
  // Resetting lets a user choose the same source again after changing its contents.
  input.value = "";
  input.click();
}

elements.chooseFolder.addEventListener("click", () => openFilePicker(elements.folderInput));
elements.chooseFiles.addEventListener("click", () => openFilePicker(elements.fileInput));
elements.folderInput.addEventListener("change", () => loadFiles(elements.folderInput.files));
elements.fileInput.addEventListener("change", () => loadFiles(elements.fileInput.files));
elements.playPause.addEventListener("click", togglePlayback);
elements.previous.addEventListener("click", playPrevious);
elements.next.addEventListener("click", playNext);

elements.shuffle.addEventListener("click", () => {
  shuffleEnabled = !shuffleEnabled;
  updateShuffleButton();
  saveSettings();
  setStatus(shuffleEnabled ? "Shuffle is on." : "Shuffle is off.");
});

elements.repeat.addEventListener("click", () => {
  repeatMode = repeatMode === "off" ? "all" : repeatMode === "all" ? "one" : "off";
  updateRepeatButton();
  saveSettings();
  setStatus(`Repeat ${repeatMode === "off" ? "is off" : `is set to ${repeatMode}`}.`);
});

elements.tuningToggle.addEventListener("click", () => {
  tuning528Enabled = !tuning528Enabled;
  updateTuning();
  saveSettings();
  setStatus(
    tuning528Enabled
      ? "528 Hz tuning is on. Playback pitch and speed are 20% higher."
      : "Standard 440 Hz tuning is on."
  );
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
  saveSettings();
});

elements.search.addEventListener("input", () => {
  filterQuery = elements.search.value.trim().toLocaleLowerCase();
  renderPlaylist();
});

elements.clearLibrary.addEventListener("click", () => {
  resetPlayer();
  elements.folderInput.value = "";
  elements.fileInput.value = "";
  setStatus("Playlist cleared. Choose a folder or files to start again.");
});

let dragDepth = 0;
elements.libraryPicker.addEventListener("dragenter", (event) => {
  event.preventDefault();
  dragDepth += 1;
  elements.libraryPicker.classList.add("is-dragging");
});
elements.libraryPicker.addEventListener("dragover", (event) => {
  event.preventDefault();
  event.dataTransfer.dropEffect = "copy";
});
elements.libraryPicker.addEventListener("dragleave", () => {
  dragDepth = Math.max(0, dragDepth - 1);
  if (!dragDepth) elements.libraryPicker.classList.remove("is-dragging");
});
elements.libraryPicker.addEventListener("drop", (event) => {
  event.preventDefault();
  dragDepth = 0;
  elements.libraryPicker.classList.remove("is-dragging");
  loadFiles(event.dataTransfer.files);
});

audio.addEventListener("loadedmetadata", () => {
  elements.progress.max = String(audio.duration || 0);
  elements.duration.textContent = formatTime(audio.duration);
  elements.progress.disabled = !Number.isFinite(audio.duration) || audio.duration <= 0;
});

audio.addEventListener("timeupdate", () => {
  elements.progress.value = String(audio.currentTime || 0);
  elements.currentTime.textContent = formatTime(audio.currentTime);
  updateMediaPosition();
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

function updateMediaPosition() {
  if (!("mediaSession" in navigator) || !navigator.mediaSession.setPositionState) return;
  if (!Number.isFinite(audio.duration) || audio.duration <= 0) return;
  try {
    navigator.mediaSession.setPositionState({
      duration: audio.duration,
      playbackRate: audio.playbackRate,
      position: Math.min(audio.currentTime, audio.duration),
    });
  } catch {
    // Some browsers expose Media Session without full position support.
  }
}

function seekBy(seconds) {
  if (!Number.isFinite(audio.duration)) return;
  audio.currentTime = Math.min(audio.duration, Math.max(0, audio.currentTime + seconds));
}

document.addEventListener("keydown", (event) => {
  const target = event.target;
  const isInteractive = target instanceof Element && target.closest("button, input, textarea, select, a, [contenteditable]");
  if (isInteractive || event.altKey || event.ctrlKey || event.metaKey) return;

  if (event.code === "Space") {
    event.preventDefault();
    togglePlayback();
  } else if (event.code === "ArrowRight") {
    event.preventDefault();
    seekBy(10);
  } else if (event.code === "ArrowLeft") {
    event.preventDefault();
    seekBy(-10);
  }
});

if ("mediaSession" in navigator) {
  const mediaActions = {
    play: () => togglePlayback(),
    pause: () => audio.pause(),
    previoustrack: () => playPrevious(),
    nexttrack: () => playNext(),
    seekbackward: (details) => seekBy(-(details.seekOffset || 10)),
    seekforward: (details) => seekBy(details.seekOffset || 10),
    seekto: (details) => {
      if (Number.isFinite(details.seekTime)) audio.currentTime = details.seekTime;
    },
  };

  Object.entries(mediaActions).forEach(([action, handler]) => {
    try {
      navigator.mediaSession.setActionHandler(action, handler);
    } catch {
      // Unsupported actions vary by browser and platform.
    }
  });
}

restoreSettings();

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
