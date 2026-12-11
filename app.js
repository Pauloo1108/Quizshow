(function () {
  "use strict";

  const questions = [
    { category: "Allgemeinwissen", text: "Was ist Rosis Geheimnis?", answers: ["Sie hat ihren Hund vergiftet", "Rosis Hund wurde beim Gassi gehen erwischt", "16", "17"], correct: 2 },
    { category: "Natur", text: "Welcher Planet ist der Sonne am nächsten?", answers: ["Venus", "Merkur", "Mars", "Jupiter"], correct: 1 },
    { category: "Essen & Trinken", text: "Aus welcher Frucht wird Guacamole hauptsächlich zubereitet?", answers: ["Avocado", "Mango", "Limette", "Papaya"], correct: 0 },
    { category: "Welt & Länder", text: "Welche Stadt wird auch „die Ewige Stadt“ genannt?", answers: ["Athen", "Kairo", "Rom", "Istanbul"], correct: 2 },
    { category: "Wissenschaft", text: "Wie lautet das chemische Zeichen für Gold?", answers: ["Go", "Gd", "Ag", "Au"], correct: 3 },
    { category: "Literatur", text: "Wer schrieb den Roman „Der kleine Prinz“?", answers: ["Jules Verne", "Antoine de Saint-Exupéry", "Victor Hugo", "Albert Camus"], correct: 1 },
    { category: "Tiere", text: "Welches dieser Tiere ist ein Beuteltier?", answers: ["Koala", "Fennek", "Capybara", "Lemur"], correct: 0 },
    { category: "Musik", text: "Wie viele Tasten hat ein klassisches Klavier üblicherweise?", answers: ["76", "84", "88", "92"], correct: 2 },
    { category: "Geografie", text: "Welcher Fluss fließt durch Budapest?", answers: ["Rhein", "Donau", "Elbe", "Oder"], correct: 1 },
    { category: "Geschichte", text: "In welchem Jahr fiel die Berliner Mauer?", answers: ["1987", "1988", "1989", "1990"], correct: 2 },
    { category: "Sprache", text: "Was bezeichnet man als Palindrom?", answers: ["Ein Wort, das vorwärts und rückwärts gleich gelesen wird", "Ein Wort mit drei gleichen Vokalen", "Ein Gedicht mit vier Zeilen", "Ein Wort ohne Konsonanten"], correct: 0 },
    { category: "Astronomie", text: "Welcher Mond ist der größte im Sonnensystem?", answers: ["Titan", "Europa", "Ganymed", "Kallisto"], correct: 2 },
    { category: "Kunst", text: "Wer malte das berühmte Gemälde „Guernica“?", answers: ["Salvador Dalí", "Pablo Picasso", "Joan Miró", "Francisco Goya"], correct: 1 },
    { category: "Wissenschaft", text: "Welches Teilchen trägt eine negative elektrische Ladung?", answers: ["Proton", "Neutron", "Positron", "Elektron"], correct: 3 },
    { category: "Weltgeschichte", text: "Welche antike Stadt wurde beim Ausbruch des Vesuvs im Jahr 79 n. Chr. verschüttet?", answers: ["Pompeji", "Sparta", "Troja", "Delphi"], correct: 0 }
  ];
  const letters = ["A", "B", "C", "D"];
  const storageKey = "quizshow-game-state-v1";
  const channel = "BroadcastChannel" in window ? new BroadcastChannel("quizshow-live-v1") : null;
  const page = document.body.dataset.page;
  let state = readState();
  let serverRevision = -1;
  let localVersion = 0;
  let pendingWrites = 0;
  let serverReadInProgress = false;
  let serverAvailable = null;
  let pendingServerWrites = Promise.resolve();
  const statusIconAnimations = new WeakMap();

  function defaultFieldStates() {
    return Array.from({ length: questions.length }, () =>
      Array.from({ length: 4 }, () => ({ stadt: false, land: false, correct: false }))
    );
  }

  function hasValidFieldStates(value) {
    return Array.isArray(value) &&
      value.length === questions.length &&
      value.every(fields => Array.isArray(fields) &&
        fields.length === 4 &&
        fields.every(field => field &&
          typeof field.stadt === "boolean" &&
          typeof field.land === "boolean" &&
          typeof field.correct === "boolean"));
  }

  function defaultState() {
    return {
      current: 0,
      selected: null,
      revealed: false,
      answers: Array(questions.length).fill(null),
      reveals: Array(questions.length).fill(false),
      fieldStates: defaultFieldStates()
    };
  }

  function readState() {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey));
      if (saved && Number.isInteger(saved.current) && saved.current >= 0 && saved.current < questions.length) {
        return {
          current: saved.current,
          selected: Number.isInteger(saved.selected) && saved.selected >= 0 && saved.selected < 4 ? saved.selected : null,
          revealed: Boolean(saved.revealed),
          answers: Array.isArray(saved.answers) && saved.answers.length === questions.length ? saved.answers : Array(questions.length).fill(null),
          reveals: Array.isArray(saved.reveals) && saved.reveals.length === questions.length ? saved.reveals : Array(questions.length).fill(false),
          fieldStates: hasValidFieldStates(saved.fieldStates) ? saved.fieldStates : defaultFieldStates()
        };
      }
    } catch (error) {
      console.error("Quizshow-Spielstand konnte nicht gelesen werden.", error);
    }
    return defaultState();
  }

  function publish() {
    localVersion += 1;
    const snapshot = JSON.stringify(state);
    try {
      localStorage.setItem(storageKey, snapshot);
    } catch (error) {
      console.error("Quizshow-Spielstand konnte nicht gespeichert werden.", error);
    }
    if (channel) channel.postMessage(state);
    render();
    if (page === "controller") queueServerWrite(JSON.parse(snapshot));
  }

  function setServerStatus(available, message, error) {
    if (serverAvailable === available) return;
    serverAvailable = available;
    const connection = document.querySelector(".connection");
    if (connection) {
      connection.dataset.connected = String(available);
      connection.lastChild.nodeValue = " " + message;
    }
    if (!available) console.error("Quizshow-Spieleserver ist nicht erreichbar. OBS kann ohne state.php nicht synchronisiert werden.", error);
  }

  function isValidState(value) {
    return value &&
      Number.isInteger(value.current) && value.current >= 0 && value.current < questions.length &&
      (value.selected === null || (Number.isInteger(value.selected) && value.selected >= 0 && value.selected < 4)) &&
      typeof value.revealed === "boolean" &&
      Array.isArray(value.answers) && value.answers.length === questions.length &&
      value.answers.every(answer => answer === null || (Number.isInteger(answer) && answer >= 0 && answer < 4)) &&
      Array.isArray(value.reveals) && value.reveals.length === questions.length &&
      value.reveals.every(revealed => typeof revealed === "boolean") &&
      hasValidFieldStates(value.fieldStates);
  }

  async function requestServerState(method, body) {
    const response = await fetch("state.php", {
      method: method,
      cache: "no-store",
      headers: body ? { "Content-Type": "application/json" } : {},
      body: body ? JSON.stringify(body) : undefined
    });
    if (!response.ok) throw new Error("state.php antwortete mit HTTP " + response.status);
    const record = await response.json();
    if (!Number.isInteger(record.revision) || !isValidState(record.state)) {
      throw new Error("Der Spieleserver hat einen ungültigen Spielstand zurückgegeben.");
    }
    return record;
  }

  function queueServerWrite(snapshot) {
    pendingWrites += 1;
    pendingServerWrites = pendingServerWrites.then(async () => {
      const record = await requestServerState("POST", { state: snapshot });
      serverRevision = record.revision;
      setServerStatus(true, "Live-Synchronisierung aktiv");
    }).catch(error => {
      setServerStatus(false, "Spieleserver nicht erreichbar", error);
    }).then(() => {
      pendingWrites -= 1;
    });
  }

  async function synchronizeFromServer() {
    if (serverReadInProgress || pendingWrites > 0) return;
    serverReadInProgress = true;
    const versionAtStart = localVersion;
    try {
      const record = await requestServerState("GET");
      setServerStatus(true, "Live-Synchronisierung aktiv");
      if (record.revision < serverRevision) return;
      if (record.revision === serverRevision) return;
      serverRevision = record.revision;
      if (record.initialized === false && page === "controller") {
        queueServerWrite(JSON.parse(JSON.stringify(state)));
        return;
      }
      if (versionAtStart !== localVersion || pendingWrites > 0) return;
      state = record.state;
      try {
        localStorage.setItem(storageKey, JSON.stringify(state));
      } catch (error) {
        console.error("Quizshow-Spielstand konnte nicht lokal gespeichert werden.", error);
      }
      render();
    } catch (error) {
      setServerStatus(false, "Spieleserver nicht erreichbar", error);
    } finally {
      serverReadInProgress = false;
    }
  }

  function setCurrent(index) {
    if (index < 0 || index >= questions.length) return;
    state.current = index;
    state.selected = state.answers[index];
    state.revealed = state.reveals[index];
    publish();
  }

  function createAnswer(letter, text, className) {
    const item = document.createElement("div");
    item.className = className;
    const badge = document.createElement("span");
    badge.className = "answer-letter";
    badge.textContent = letter;
    const label = document.createElement("span");
    label.className = "answer-option-text";
    label.textContent = text;
    item.append(badge, label);
    return item;
  }

  function renderController() {
    const question = questions[state.current];
    document.getElementById("question-number").textContent = "FRAGE " + (state.current + 1) + " VON " + questions.length;
    document.getElementById("question-category").textContent = question.category;
    document.getElementById("question-text").textContent = question.text;

    const answers = document.getElementById("controller-answers");
    answers.replaceChildren();
    question.answers.forEach((answer, index) => {
      const option = createAnswer(letters[index], answer, "answer-option");
      const fieldState = state.fieldStates[state.current][index];
      const answerControl = document.createElement("div");
      answerControl.className = "answer-control";
      option.setAttribute("role", "button");
      option.setAttribute("tabindex", "0");
      option.setAttribute("aria-pressed", String(state.selected === index));
      if (state.selected === index) option.classList.add("is-selected");
      if (fieldState.correct || (state.revealed && index === question.correct)) option.classList.add("is-correct");
      if (state.revealed && state.selected === index && index !== question.correct) option.classList.add("is-wrong");
      option.addEventListener("click", () => selectAnswer(index));
      option.addEventListener("keydown", event => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          selectAnswer(index);
        }
      });

      const controls = document.createElement("div");
      controls.className = "answer-state-toggles";
      [
        ["stadt", "Stadt"],
        ["land", "Land"],
        ["correct", "Richtig"]
      ].forEach(([key, label]) => {
        const toggle = document.createElement("button");
        toggle.type = "button";
        toggle.className = "answer-state-toggle answer-state-toggle-" + key + (fieldState[key] ? " is-active" : "");
        toggle.textContent = label;
        toggle.setAttribute("aria-pressed", String(fieldState[key]));
        toggle.setAttribute("aria-label", label + " für Antwort " + letters[index]);
        toggle.addEventListener("click", () => {
          state.fieldStates[state.current][index][key] = !state.fieldStates[state.current][index][key];
          publish();
        });
        controls.append(toggle);
      });

      answerControl.append(option, controls);
      answers.append(answerControl);
    });

    const status = document.getElementById("answer-status");
    if (state.revealed) {
      status.textContent = state.selected === null
        ? "Richtige Antwort: " + letters[question.correct] + " – " + question.answers[question.correct]
        : (state.selected === question.correct ? "Richtig! " : "Leider falsch. ") + "Richtige Antwort: " + letters[question.correct] + " – " + question.answers[question.correct];
    } else if (state.selected !== null) {
      status.innerHTML = "Protokollierte Antwort: <strong>" + letters[state.selected] + " – " + escapeHtml(question.answers[state.selected]) + "</strong>";
    } else {
      status.textContent = "Noch keine Antwort ausgewählt.";
    }
    document.getElementById("clear-answer").disabled = state.selected === null || state.revealed;
    document.getElementById("reveal-answer").disabled = state.revealed;
    document.getElementById("previous-question").disabled = state.current === 0;
    document.getElementById("next-question").disabled = state.current === questions.length - 1;

    const dots = document.getElementById("question-dots");
    dots.replaceChildren();
    questions.forEach((_, index) => {
      const dot = document.createElement("button");
      dot.type = "button";
      dot.className = "question-dot" + (index === state.current ? " is-current" : "") + (state.answers[index] !== null ? " is-answered" : "");
      dot.textContent = String(index + 1);
      dot.setAttribute("aria-label", "Frage " + (index + 1));
      dot.setAttribute("aria-current", index === state.current ? "step" : "false");
      dot.addEventListener("click", () => setCurrent(index));
      dots.append(dot);
    });
  }

  function renderDisplay() {
    const question = questions[state.current];
    const questionText = document.getElementById("show-question-text");
    if (questionText.textContent !== question.text) questionText.textContent = question.text;

    const answers = document.getElementById("show-answers");
    if (answers.dataset.questionIndex !== String(state.current) || answers.children.length !== question.answers.length) {
      answers.querySelectorAll(".answer-status-icon").forEach(icon => {
        const animation = statusIconAnimations.get(icon);
        if (animation) animation.destroy();
        statusIconAnimations.delete(icon);
      });
      answers.replaceChildren();
      answers.dataset.questionIndex = String(state.current);
      question.answers.forEach((answer, index) => {
        const option = createAnswer(letters[index], answer, "show-answer");
        option.dataset.side = index % 2 === 0 ? "left" : "right";

        const icons = document.createElement("span");
        icons.className = "answer-icons";
        icons.setAttribute("aria-label", "Antwortstatus");
        option.append(icons);
        answers.append(option);
      });
    }

    question.answers.forEach((_, index) => {
      const option = answers.children[index];
      const fieldState = state.fieldStates[state.current][index];
      const letter = option.querySelector(".answer-letter");
      const revealedCorrectAnswer = state.revealed && index === question.correct;
      letter.classList.toggle("is-city-logged", fieldState.stadt && !revealedCorrectAnswer);
      letter.classList.toggle("is-land-logged", fieldState.land && !revealedCorrectAnswer);
      option.classList.toggle("is-correct", state.revealed && index === question.correct);
      const icons = option.querySelector(".answer-icons");
      updateStatusIcon(icons, "Stadt", "Stadt.json", fieldState.stadt);
      updateStatusIcon(icons, "Land", "Land.json", fieldState.land);
    });
  }

  function updateStatusIcon(container, label, path, active) {
    const className = "answer-status-icon-" + label.toLocaleLowerCase("de");
    let icon = container.querySelector("." + className);
    if (!active && !icon) return;

    if (!icon) {
      icon = appendStatusIcon(container, label, path);
      icon.dataset.active = "true";
      // Flush the hidden scale so the first class change transitions from zero.
      void icon.offsetWidth;
      icon.classList.add("is-active");
      icon.removeAttribute("aria-hidden");
      const animation = statusIconAnimations.get(icon);
      if (animation) animation.play();
      return;
    }

    const wasActive = icon.dataset.active === "true";
    if (wasActive === active) return;
    icon.dataset.active = String(active);
    if (active) {
      icon.classList.add("is-active");
      icon.removeAttribute("aria-hidden");
      const animation = statusIconAnimations.get(icon);
      if (animation) animation.play();
    } else {
      icon.classList.remove("is-active");
      icon.setAttribute("aria-hidden", "true");
      const animation = statusIconAnimations.get(icon);
      if (animation) animation.pause();
    }
  }

  function appendStatusIcon(container, label, path) {
    const icon = document.createElement("span");
    icon.className = "answer-status-icon answer-status-icon-" + label.toLocaleLowerCase("de");
    icon.setAttribute("role", "img");
    icon.setAttribute("aria-label", label + " hat eingeloggt");
    icon.setAttribute("aria-hidden", "true");
    container.append(icon);

    if (!window.lottie) {
      console.error("Der lokale Lottie-Renderer konnte nicht geladen werden.");
      return icon;
    }
    const animation = window.lottie.loadAnimation({
      container: icon,
      renderer: "svg",
      loop: false,
      autoplay: false,
      path: path
    });
    statusIconAnimations.set(icon, animation);
    // The supplied icons occupy different positions on their 1134x842 canvases.
    const crop = label === "Stadt" ? [57, 132] : [535, 132];
    animation.addEventListener("DOMLoaded", () => {
      const svg = icon.querySelector("svg");
      if (svg) svg.setAttribute("viewBox", crop[0] + " " + crop[1] + " 500 500");
    });
    return icon;
  }

  function render() {
    if (page === "controller") renderController();
    if (page === "display") renderDisplay();
  }

  function selectAnswer(index) {
    if (state.revealed) return;
    state.selected = index;
    state.answers[state.current] = index;
    publish();
  }

  function escapeHtml(value) {
    return value.replace(/[&<>"']/g, character => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[character]);
  }

  if (channel) {
    channel.addEventListener("message", event => {
      if (!event.data || !Number.isInteger(event.data.current)) return;
      state = event.data;
      render();
    });
  }
  window.addEventListener("storage", event => {
    if (event.key === storageKey && event.newValue) {
      state = readState();
      render();
    }
  });

  if (page === "controller") {
    document.getElementById("previous-question").addEventListener("click", () => setCurrent(state.current - 1));
    document.getElementById("next-question").addEventListener("click", () => setCurrent(state.current + 1));
    document.getElementById("clear-answer").addEventListener("click", () => {
      if (state.revealed) return;
      state.selected = null;
      state.answers[state.current] = null;
      publish();
    });
    document.getElementById("reveal-answer").addEventListener("click", () => {
      state.revealed = true;
      state.reveals[state.current] = true;
      state.fieldStates[state.current][questions[state.current].correct].correct = true;
      publish();
    });
    document.getElementById("reset-game").addEventListener("click", () => {
      if (!window.confirm("Möchtest du den Spielstand wirklich zurücksetzen?")) return;
      state = defaultState();
      publish();
    });
  }

  render();
  synchronizeFromServer();
  window.setInterval(synchronizeFromServer, 750);
}());
