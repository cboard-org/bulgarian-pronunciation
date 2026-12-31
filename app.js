"use strict";
const $ = (x) => document.getElementById(x),
  icons = {
    down: "M6 9l6 6 6-6",
    moon: "M21 13a9 9 0 0 1-10-10A9 9 0 1 0 21 13Z",
    sun: "M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M17.6 6.4L19 5",
    speaker: "M4 9h4l5-4v14l-5-4H4zM17 9q3 3 0 6M20 5q6 7 0 14",
    close: "M6 6l12 12M18 6L6 18",
    sound: "M3 10v4M7 6v12M12 3v18M17 7v10M21 10v4",
    play: "M7 4l12 8-12 8z",
    stop: "M6 6h12v12H6z",
    check: "M4 13l5 5L20 6",
    left: "M15 5l-7 7 7 7",
    right: "M9 5l7 7-7 7",
    undo: "M20 6v6h-6M20 12a8 8 0 10-1 5",
    export: "M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4",
  };
function icon(n) {
  return (
    '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="' +
    icons[n] +
    '"/></svg>'
  );
}
for (let e of document.querySelectorAll("[data-icon]"))
  e.insertAdjacentHTML("afterbegin", icon(e.dataset.icon));
applyTheme();
$("theme").onclick = () => {
  themePreference =
    document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  applyTheme();
  try {
    localStorage.setItem("cboard-listen-theme", themePreference);
  } catch {}
};
const put = (id, t) => ($(id).textContent = t),
  hide = (id, t) => ($(id).hidden = !!t),
  norm = (t) => t.normalize("NFC").toLocaleLowerCase("bg-BG").trim();
const verdict = {
  a: "Сега",
  b: "Проба",
  same: "Звучат еднакво",
  flag: "Нито едно",
};
const index = new Map(items.map((x) => [x.id, x]));
const priorities = items.slice(0, 50),
  sets = [priorities];
for (let i = 50; i < items.length; i += 50) sets.push(items.slice(i, i + 50));
const picker = $("setPicker");
sets.forEach((_, i) => picker.add(new Option("", String(i))));
function updateOption(set, i) {
  const left = set.length - set.filter(done).length;
  picker.options[i].text =
    "Група " + (i + 1) + " · " + (left ? left + " остават" : "Готово");
}
function selectSet(set) {
  queue = set;
  show(set.find((x) => !done(x)) || set[0]);
}
picker.onchange = () => selectSet(sets[picker.selectedIndex]);
const meaning = (x) => x.en;
const storeKey = "cboard-listen-" + revision,
  synth = window.speechSynthesis;
let records = new Map(),
  last = [],
  queue = priorities,
  current = null,
  voices = [],
  heard = new Set(),
  playing = null,
  token = 0,
  timer,
  pause,
  autoplay;
function recordKey(id, v, r) {
  return JSON.stringify([id, v, r]);
}
function voice() {
  return voices.find((v) => v.voiceURI === $("voice").value) || voices[0];
}
function voiceName() {
  let v = voice();
  return v ? v.name + " · " + v.lang : "—";
}
function key() {
  return recordKey(current.id, voiceName(), $("speed").value);
}
function isPair(x) {
  return x.a !== x.b;
}
function done(x) {
  return records.has(recordKey(x.id, voiceName(), $("speed").value));
}
function readFile(d) {
  if (
    !d ||
    d.revision !== revision ||
    !Array.isArray(d.decisions) ||
    d.decisions.length > 60000
  )
    throw Error();
  let out = new Map();
  for (let r of d.decisions) {
    if (
      !r ||
      !index.has(r.id) ||
      !Object.hasOwnProperty.call(verdict, r.choice) ||
      typeof r.choice !== "string"
    )
      throw Error();
    const x = index.get(r.id);
    if (
      r.a !== x.a ||
      r.b !== x.b ||
      !["1", ".8", ".65"].includes(r.rate) ||
      !isPair(x)
    )
      throw Error();
    for (let [k, n] of Object.entries({
      voice: 300,
      note: 1200,
      custom: 240,
      time: 40,
    }))
      if (typeof r[k] !== "string" || r[k].length > n) throw Error();

    let row = {
      id: x.id,
      meaning: x.en,
      source: x.src,
      a: x.a,
      b: x.b,
      voice: r.voice,
      rate: r.rate,
      choice: r.choice,
      note: r.note,
      custom: r.custom,
      lettersChanged: !!r.custom && norm(r.custom) !== norm(x.a),
      time: r.time,
    };
    out.set(recordKey(r.id, r.voice, r.rate), row);
  }
  return out;
}
function serialize() {
  return JSON.stringify(
    {
      revision,
      decisions: [...records.values()].map((r) => {
        const x = index.get(r.id);
        const keyFor = (id) => symbolKeys[id];
        const keys = x.parts
          ? { parts: x.parts.map(keyFor) }
          : { key: keyFor(x.id) };
        // A preference is not permission to publish, and a phrase is never a translation key.
        return {
          ...r,
          language: "bg-BG",
          ...keys,
          preferredText: r.choice === "b" ? r.b : r.choice === "a" ? r.a : null,
        };
      }),
    },
    null,
    2,
  );
}
function trouble(t) {
  put("storage", t);
  hide("storage", false);
}
let lock = false;
try {
  let raw = localStorage.getItem(storeKey);
  if (raw) records = readFile(JSON.parse(raw));
} catch (e) {
  lock = true;
  trouble("Оценките не се отварят. Изтегли ги, преди да излезеш.");
}
function persist() {
  try {
    if (!lock)
      localStorage.setItem(
        storeKey,
        JSON.stringify({ revision, decisions: [...records.values()] }),
      );
  } catch (e) {
    trouble("Грешка при запазването. Изтегли оценките, преди да излезеш.");
  }
}
const dialog = () => document.querySelector("dialog[open]");
const reviewed = (x) =>
  records.get(recordKey(x.id, voiceName(), $("speed").value));

function status(message) {
  put("msg", message);
  hide("undo", !last.length);
}
function openDialog(id) {
  stop();
  dialog()?.close();
  $(id).showModal();
}
for (const d of document.querySelectorAll("dialog")) {
  for (const button of d.querySelectorAll("[data-close]"))
    button.onclick = () => d.close();
  d.addEventListener("close", () => {
    if (!dialog()) stop();
  });
  d.addEventListener("click", (e) => {
    const r = d.getBoundingClientRect();
    if (
      e.target === d &&
      (e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom)
    )
      d.close();
  });
}
let preferredVoice;
try {
  preferredVoice = localStorage.getItem(storeKey + "-voice");
  const speed = localStorage.getItem(storeKey + "-speed");
  if (["1", ".8", ".65"].includes(speed)) $("speed").value = speed;
} catch {}
let confirmed = false;
const deviceVoice = {
  name: "Системен · Български",
  lang: "bg-BG",
  voiceURI: "device-bg-BG",
  localService: false,
};
$("testSpeech").onclick = () => {
  stop();
  const stamp = token;
  hide("useSpeech", true);
  put("testResult", "Проба на гласа…");
  const fail = () => {
    if (stamp === token) {
      stop();
      put("testResult", "Инсталирай български глас и рестартирай браузъра.");
    }
  };
  try {
    const u = new SpeechSynthesisUtterance("Здравейте");
    u.lang = "bg-BG";
    playing = { id: "test", u };
    u.onend = () => {
      if (stamp !== token) return;
      clearTimeout(timer);
      playing = null;
      put("testResult", "Чу ли ясно „Здравейте“?");
      hide("useSpeech", false);
    };
    u.onerror = fail;
    timer = setTimeout(fail, 12000);
    synth.speak(u);
  } catch (e) {
    fail();
  }
};
$("useSpeech").onclick = () => {
  confirmed = true;
  loadVoices();
  $("settings").close();
};
function loadVoices() {
  const old = $("voice").value;
  const rank = (v) =>
    v.name.toLowerCase().includes("daria") ? 0 : v.localService ? 1 : 2;
  voices =
    synth && window.SpeechSynthesisUtterance
      ? synth
          .getVoices()
          .filter((v) => /^bg(?:[-_]|$)/i.test(v.lang))
          .sort((a, b) => rank(a) - rank(b))
      : [];
  if (!voices.length && confirmed) voices = [deviceVoice];
  hide(
    "voiceCheck",
    voices.length ||
      !synth ||
      !window.SpeechSynthesisUtterance ||
      !/android/i.test(navigator.userAgent),
  );
  $("voice").replaceChildren(
    ...voices.map(
      (v) =>
        new Option(
          v.name +
            " · " +
            v.lang +
            (v === deviceVoice
              ? " · Системен"
              : v.localService
                ? ""
                : " · онлайн"),
          v.voiceURI,
        ),
    ),
  );
  const selected =
    voices.find((v) => v.voiceURI === preferredVoice) ||
    voices.find((v) => v.voiceURI === old);
  if (selected) $("voice").value = selected.voiceURI;
  if (!voices.length) $("voice").add(new Option("Няма глас", ""));
  $("voice").disabled = !voices.length;
  hide("voiceSelect", !voices.length);
  hide("playbackOptions", !voices.length);
  hide("warning", voices.length || !$("voiceCheck").hidden);
  if (!current || old !== $("voice").value) changeVoice(!old);
}
function changeVoice(resume = false) {
  last = [];
  put("voiceName", voice()?.name || "Избери глас");
  $("audioSettings").setAttribute(
    "aria-label",
    "Настройки на гласа · " + voiceName(),
  );
  sets.forEach(updateOption);
  if (resume) {
    let saved;
    try {
      saved = localStorage.getItem(storeKey + "-set");
    } catch {}
    queue = sets[saved] || priorities;
    const next = queue.find((x) => !done(x));
    if (!next) {
      current = queue[queue.length - 1];
      finishList();
      return;
    }
    show(next);
  } else {
    if ($("work").hidden) {
      queue = priorities;
      show(queue.find((x) => !done(x)) || queue[0]);
    } else show(current);
  }
}
$("audioSettings").onclick = () => openDialog("settings");
for (const n of ["voice", "speed"])
  $(n).onchange = () => {
    preferredVoice = $("voice").value;
    try {
      localStorage.setItem(storeKey + "-voice", preferredVoice);
      localStorage.setItem(storeKey + "-speed", $("speed").value);
    } catch {}
    changeVoice();
  };
function playerLabel() {
  const busy = !!playing;
  const text = busy ? "Спри" : !voice() ? "Избери глас" : "Чуй и двете";
  $("both").innerHTML = icon(busy ? "stop" : "play") + text;
}
function stop() {
  token++;
  clearTimeout(timer);
  clearTimeout(pause);
  clearTimeout(autoplay);
  const old = playing;
  playing = null;
  if (old && synth) synth.cancel();
  for (const id of ["a", "b"]) $(id).classList.remove("active");
  if (current) playerLabel();
}
function enableVotes() {
  const ready = heard.size === 2;
  for (const id of ["chooseA", "chooseB", "same", "flag"])
    $(id).setAttribute("aria-disabled", String(!ready));
  for (const id of ["a", "b"]) $(id).classList.toggle("heard", heard.has(id));
}
function play(ids) {
  stop();
  if (!voice()) {
    openDialog("settings");
    return;
  }
  if (document.activeElement === document.body)
    $("both").focus({ preventScroll: true });
  const stamp = token,
    x = current;
  status("");
  const error = (message) => {
    if (stamp !== token) return;
    stop();
    status(message);
  };
  function say(i) {
    if (stamp !== token || x !== current) return;
    const id = ids[i],
      text = x[id];
    try {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = voice().lang.replace("_", "-");
      if (voice() !== deviceVoice) u.voice = voice();
      u.rate = Number($("speed").value);
      playing = { id, u };
      playerLabel();
      $(id).classList.add("active");
      put(
        "announcer",
        id === "a" ? "Звучи първата версия" : "Звучи втората версия",
      );
      timer = setTimeout(
        () => error("Грешка при възпроизвеждането. Опитай с друг глас."),
        22000,
      );
      u.onerror = () => {
        if (playing?.u === u)
          error("Грешка при възпроизвеждането. Опитай с друг глас.");
      };
      u.onend = () => {
        if (stamp !== token || playing?.u !== u) return;
        clearTimeout(timer);
        $(id).classList.remove("active");
        heard.add(id);
        enableVotes();
        if (i + 1 < ids.length) pause = setTimeout(() => say(i + 1), 380);
        else {
          playing = null;
          playerLabel();
          put("announcer", "Край на записа");
        }
      };
      synth.speak(u);
    } catch (e) {
      error("Грешка при възпроизвеждането. Опитай с друг глас.");
    }
  }
  say(0);
}
function togglePlay() {
  if (playing) stop();
  else play(["a", "b"]);
}
$("both").onclick = togglePlay;
for (const id of ["a", "b"])
  $(id).onclick = () => (playing?.id === id ? stop() : play([id]));
function picture(parent, file) {
  const image = new Image();
  image.alt = "";
  image.width = 176;
  image.height = 176;
  image.src = images[file];
  parent.append(image);
}
function progress() {
  $("export").disabled = $("download").disabled = !records.size;
  $("export").title =
    "Изтегляне на оценките като JSON" + " (" + records.size + ")";
  const n = queue.filter(done).length;
  const position = sets.indexOf(queue);
  picker.selectedIndex = position;
  updateOption(queue, position);
  put("listName", "Група " + (position + 1) + " / " + sets.length);
  try {
    localStorage.setItem(storeKey + "-set", String(position));
  } catch {}
  $("progress").max = queue.length;
  $("progress").value = n;
  put("progressText", n + " / " + queue.length);
  $("progress").setAttribute(
    "aria-valuetext",
    n + " / " + queue.length + " оценени",
  );
  return n;
}
function fitText() {
  if (!current) return;
  const title = $("en");
  title.style.fontSize = "";
  let titleSize = parseFloat(getComputedStyle(title).fontSize);
  const details = $("details");
  while (details.scrollHeight > details.clientHeight && titleSize > 14)
    title.style.fontSize = --titleSize + "px";
  const nodes = [$("before"), $("after")];
  for (const el of nodes) el.style.fontSize = "";
  let size = parseFloat(getComputedStyle(nodes[0]).fontSize);
  const fits = () =>
    nodes.every(
      (el) =>
        !el.offsetWidth ||
        (el.scrollHeight <=
          el.parentNode.clientHeight -
            parseFloat(getComputedStyle(el.parentNode).gridTemplateRows) -
            3 &&
          el.scrollWidth <= el.clientWidth + 1),
    );
  while (!fits() && size > 13) {
    size -= 1;
    for (const el of nodes) el.style.fontSize = size + "px";
  }
}
function show(x, message = "") {
  stop();
  current = x;
  heard.clear();
  hide("work", false);
  hide("complete", true);
  progress();
  $("prev").disabled = x === priorities[0];
  const atEnd = x === queue[queue.length - 1];
  $("next").disabled = false;
  $("next").title = atEnd ? "Завърши групата" : "Пропусни";
  $("next").setAttribute("aria-label", $("next").title);
  put("en", meaning(x));
  $("en").classList.toggle("long", meaning(x).length > 17);
  showCue(x);
  $("art").replaceChildren();
  const pictures = x.parts ? x.pic : x.pic.slice(0, 1);
  for (const f of pictures) picture($("art"), f);
  if (!pictures.length) $("art").innerHTML = icon("sound");
  put("before", x.a);
  put("after", x.b);
  const saved = reviewed(x);
  for (const [id, c] of Object.entries({
    chooseA: "a",
    chooseB: "b",
    same: "same",
    flag: "flag",
  })) {
    $(id).setAttribute("aria-pressed", String(saved?.choice === c));
  }
  playerLabel();
  enableVotes();
  fitText();
  status(
    message ||
      (!voice()
        ? "Избери български глас."
        : saved
          ? "Запазено · " + verdict[saved.choice]
          : ""),
  );
  put("announcer", "");
}
function move(by) {
  if ($("work").hidden) {
    if (by < 0) show(current);
    return;
  }
  if (by < 0 && current === queue[0] && queue !== priorities) {
    queue = sets[sets.indexOf(queue) - 1];
    show(queue[queue.length - 1]);
    return;
  }
  const x = queue[queue.indexOf(current) + by];
  if (x) show(x);
  else if (by > 0) finishList();
}
$("prev").onclick = () => move(-1);
$("next").onclick = () => move(1);
window.addEventListener("resize", fitText);
function decide(choice) {
  if (heard.size !== 2) {
    status("Чуй първо и двете версии.");
    return;
  }
  const x = current,
    k = key(),
    old = records.get(k);
  stop();
  last.push({ k, old, x, queue });
  records.set(k, {
    id: x.id,
    meaning: x.en,
    source: x.src,
    a: x.a,
    b: x.b,
    choice,
    voice: voiceName(),
    rate: $("speed").value,
    note: old?.note || "",
    custom: old?.custom || "",
    lettersChanged: old?.lettersChanged || false,
    time: new Date().toISOString(),
  });
  persist();
  const next = queue.slice(queue.indexOf(x) + 1).find((y) => !done(y));
  if (!next) {
    finishList();
    return;
  }
  show(next, "Запазено · " + verdict[choice]);
  $("both").focus({ preventScroll: true });
  if ($("auto").checked && voice()) autoplay = setTimeout(togglePlay, 260);
}
$("same").onclick = () => decide("same");
$("flag").onclick = () => decide("flag");
$("chooseA").onclick = () => decide("a");
$("chooseB").onclick = () => decide("b");
function nextSet() {
  return sets
    .slice(sets.indexOf(queue) + 1)
    .find((set) => set.some((x) => !done(x)));
}
function finishList() {
  stop();
  const count = progress();
  hide("work", true);
  hide("complete", false);
  $("prev").disabled = false;
  $("next").disabled = true;
  put("headline", count === queue.length ? "Готово" : "Край на групата");
  put(
    "summary",
    count +
      " / " +
      queue.length +
      " оценени." +
      (records.size ? " Изпрати изтегления файл на екипа на Cboard." : ""),
  );
  hide("continue", !nextSet());
  hide("undoLast", !last.length);
  $(records.size ? "download" : nextSet() ? "continue" : "prev").focus({
    preventScroll: true,
  });
}
function undo() {
  const z = last.pop();
  if (!z) return;
  if (z.old) records.set(z.k, z.old);
  else records.delete(z.k);
  persist();
  queue = z.queue;
  show(z.x, "Изборът е отменен");
}
$("undo").onclick = $("undoLast").onclick = undo;
function showCue(x) {
  put("cue", x.tip);
}
$("download").onclick = $("export").onclick = () => {
  let link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([serialize()], { type: "application/json" }),
  );
  link.download = "Cboard-bg-BG-" + records.size + ".json";
  document.body.append(link);
  link.click();
  setTimeout(() => {
    URL.revokeObjectURL(link.href);
    link.remove();
  }, 15000);
};
document.addEventListener("keydown", (e) => {
  if (e.target === picker || dialog() || e.altKey || e.metaKey || e.ctrlKey)
    return;
  if (e.key === "Escape") stop();
  else if (
    !e.shiftKey &&
    !e.isComposing &&
    /^[12]$/.test(e.key) &&
    !$("work").hidden &&
    $("work").contains(e.target)
  ) {
    e.preventDefault();
    if (!e.repeat && heard.size === 2) decide(e.key === "1" ? "a" : "b");
  } else if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
    e.preventDefault();
    move(e.key === "ArrowRight" ? 1 : -1);
  } else if (
    !$("work").hidden &&
    e.key === " " &&
    !e.target.closest("button")
  ) {
    e.preventDefault();
    if (!e.repeat) togglePlay();
  }
});
synth?.addEventListener("voiceschanged", loadVoices);
window.addEventListener("pagehide", stop);
loadVoices();
document.documentElement.classList.add("ready");
