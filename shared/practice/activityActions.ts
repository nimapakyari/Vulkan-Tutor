// Serialized alongside the practice skin, for current recipes and older saved scenes.
export function installActivityActions(recipeTitle = "", hostHint = false) {
  const actionSelector = "button,[role=button],input[type=submit]";
  const findLabel = (control: Element) => (control.getAttribute("aria-label") ||
    (control instanceof HTMLInputElement ? control.value : control.textContent) || control.getAttribute("title") || "").trim();
  const isCheckAction = (control?: Element | null) => Boolean(control && (control.hasAttribute("data-practice-check") ||
    control.getAttribute("data-activity-action") === "check" ||
    /^(?:(?:check|submit|validate|grade)(?:\s|$)|بررسی(?:\s|$)|ارسال(?:\s|$)|تصحیح(?:\s|$))/iu.test(findLabel(control))));
  function decorate(control: Element) {
    const label = findLabel(control);
    if (control instanceof HTMLButtonElement && !control.children.length && !control.hasAttribute("data-any-primary")) {
      const helper = /^(?:get a hint|show hint|hint|راهنما)$/iu.test(label) ? "hint" :
        /^(?:see an example|show example|نمونه)$/iu.test(label) ? "example" : null;
      if (helper) {
        control.dataset.helper = helper;
        control.dataset.tooltip = label;
        control.setAttribute("aria-label", label);
      }
    }
    const authored = control.getAttribute("data-action");
    const kind = isCheckAction(control) ? "check" : control.getAttribute("data-activity-action") ?? (
      /^(?:reset|start over|restart)(?:\s|$)|^(?:شروع دوباره|بازنشانی|از نو)(?:\s|$)/iu.test(label) ? "reset" :
      /^(?:retry|try again)(?:\s|$)|^تلاش دوباره(?:\s|$)/iu.test(label) ? "retry" :
      authored && /^(?:play|pause|stop|replay|step)$/.test(authored) ? "transport" :
      /^(?:play|pause|replay)(?:\s|$)|^(?:پخش|مکث)(?:\s|$)/iu.test(label) ? "transport" :
      control.hasAttribute("data-any-primary") ? "primary" : undefined);
    if (kind) control.setAttribute("data-activity-action", kind);
    if (kind === "check") control.setAttribute("data-practice-check", "");
  }
  document.addEventListener("DOMContentLoaded", () => {
    for (const control of document.querySelectorAll(actionSelector)) decorate(control);
    // Move the live controls, keeping the original listeners and saved state.
    const listen = document.getElementById("phrase-listen");
    if (listen) document.querySelector(".phrase-top")?.append(listen);
    // Saved recipes create the input only after the learner spots the error.
    // Return the original before the next sentence replaces all its children.
    const original = document.getElementById("phrase-original");
    const sentence = document.getElementById("phrase-sentence");
    if (original && sentence) {
      const syncEdit = () => {
        const input = sentence.querySelector<HTMLInputElement>("#phrase-input");
        if (input && !input.readOnly && !original.hidden) {
          if (input.previousSibling !== original) input.before(original);
        } else if (sentence.contains(original)) sentence.before(original);
      };
      const observer = new MutationObserver(syncEdit);
      observer.observe(sentence, { childList:true, subtree:true, attributes:true, attributeFilter:["readonly"] });
      syncEdit();
    }
    const guide = document.getElementById("writing-drills-toggle");
    const tips = document.getElementById("writing-tip");
    if (guide && tips && document.getElementById("writing-join")) {
      const guidePanel = guide.closest("details");
      if (guidePanel) {
        // Read the question before opening its optional sentence scaffold.
        tips.after(guidePanel);
        if (guide.textContent === "Build it sentence by sentence") {
          guide.textContent = "Sentence guide";
          // Previously published writing frames hide the main draft on toggle.
          const draft = document.getElementById("scene-draft");
          if (draft) {
            const keepDraft = () => { if (draft.hidden) draft.hidden = false; };
            new MutationObserver(keepDraft).observe(draft,{attributes:true,attributeFilter:["hidden"]});
            keepDraft();
          }
        }
      }
    }
    const table = document.querySelector<HTMLTableElement>(".writing-evidence .chart-data table");
    if (table?.tHead && table.tBodies[0]) {
      const output = document.createElement("output");
      output.className = "writing-values";
      output.hidden = true;
      const summary = table.closest("details")?.querySelector("summary");
      if (summary && document.documentElement.hasAttribute("data-language-practice")) summary.textContent = "Compare values";
      table.closest("details")?.after(output);
      const chosen: HTMLButtonElement[] = [];
      for (const row of table.tBodies[0].rows) {
        for (const cell of Array.from(row.cells).slice(1)) {
          const column = table.tHead.rows[0].cells[cell.cellIndex];
          if (!column) continue;
          const button = document.createElement("button");
          button.type = "button";
          button.textContent = cell.textContent;
          cell.setAttribute("aria-label", cell.textContent ?? "");
          const text = [column.textContent, row.cells[0].textContent, cell.textContent].join(" · ");
          button.setAttribute("aria-label", text);
          button.setAttribute("aria-pressed", "false");
          button.addEventListener("click", () => {
            const index = chosen.indexOf(button);
            if (index >= 0) chosen.splice(index, 1);
            else {
              if (chosen.length === 2) chosen.shift()?.setAttribute("aria-pressed", "false");
              chosen.push(button);
            }
            button.setAttribute("aria-pressed", String(index < 0));
            output.hidden = !chosen.length;
            output.replaceChildren(...chosen.map(item => {
              const value = document.createElement("span");
              value.textContent = item.getAttribute("aria-label");
              return value;
            }));
          });
          cell.replaceChildren(button);
        }
      }
    }
    const prompt = document.querySelector(".compose-prompt");
    if (prompt) document.querySelector(".compose-card")?.prepend(prompt);
    const task = document.querySelector(".lab-instructions");
    const context = document.querySelector(".lab-context");
    if (task && context) context.before(task);
    // Apply this only to a compiled recipe paired with its actual host title.
    // Standalone exercises and custom HTML must remain self-contained.
    const recipe = recipeTitle && document.querySelector<HTMLElement>("main.recipe[data-scene-kind]");
    if (recipe) {
      const answer = recipe.querySelector<HTMLTextAreaElement>("#scene-draft, #lab-draft, #voice-draft, #tense-draft");
      if (answer && !answer.placeholder) {
        answer.placeholder = recipe.lang === "fa" ? "پاسخ شما" : "Your response";
      }
      const question = recipe.querySelector<HTMLLabelElement>('.writing-editor label[for="scene-draft"]');
      const evidence = recipe.querySelector(".writing-evidence");
      if (question && evidence) evidence.before(question);
      if (question && tips && hostHint && tips.textContent?.trim()) {
        const toggle = document.createElement("button");
        toggle.type = "button";
        toggle.dataset.helper = "hint";
        toggle.setAttribute("aria-controls", tips.id);
        toggle.textContent = recipe.lang === "fa" ? "راهنما" : "Hint";
        question.after(toggle, tips);
        const draft = question.control;
        const otherIds = (draft?.getAttribute("aria-describedby") ?? "").split(/\s+/).filter(name => name && name !== tips.id);
        const expand = (show: boolean) => {
          tips.hidden = !show;
          toggle.setAttribute("aria-expanded", String(show));
          const names = show ? [...otherIds, tips.id] : otherIds;
          if (names.length) draft?.setAttribute("aria-describedby", names.join(" "));
          else draft?.removeAttribute("aria-describedby");
        };
        toggle.onclick = () => expand(Boolean(tips.hidden));
        expand(false);
      }

      // Suppress only literal repeats. Do not elide numbers, symbols, cues
      // with their own controls, or text that differs in case or meaning.
      const copy = (text: string | null) => text?.normalize("NFC").trim().replace(/\s+/gu, " ").replace(/[.。]$/u, "");
      const title = copy(recipeTitle);
      const leads = recipe.querySelectorAll<HTMLElement>([
        "figure > figcaption:first-child", ".play-prompt", ".compose-prompt", "#lab-task",
        ".lab-situation", "label[for=scene-draft]", "label[for=voice-draft]", "label[for=tense-draft]",
        ".register-intent strong", ".programming-lab-question", ".computing-prompt",
        ".array-prompt", ".scene-question", ".guitar-prompt", ".guitar-score-prompt", ".scope-task", ".workshop-instruction",
      ].join(","));
      for (const lead of leads) {
        if (lead.childElementCount) continue;
        const update = () => lead.toggleAttribute("data-repeat-title", Boolean(title && title === copy(lead.textContent)));
        update();
        if (lead.id) new MutationObserver(update).observe(lead, { childList:true, characterData:true, subtree:true });
      }
      const situation = recipe.querySelector<HTMLElement>(".lab-situation");
      const cue = recipe.querySelector("#lab-cue");
      if (situation && cue) {
        // A yes/no question can reappear verbatim as a statement in a
        // longer exam prompt. Preserve word order, numbers and negation.
        const words = (value: string | null) => copy(value)?.toLowerCase().replace(/[?？!؟]$/u, "") ?? "";
        const question = words(situation.textContent);
        const [first, ...rest] = question.split(" ");
        const forms = [question];
        if (/^(should|can|will|must|could|would|may|might|is|was|were|are|has|have|had)$/u.test(first) &&
            /\?\s*$/u.test(situation.textContent ?? "")) {
          for (let i = 1; i < Math.min(rest.length, 7); i++) {
            forms.push([...rest.slice(0, i), first, ...rest.slice(i)].join(" "));
          }
        }
        const syncSituation = () => {
          const line = words(cue.textContent);
          const prompt = " " + line.replace(/[.!?。؟,;:]+(?=\s|$)/gu, " ") + " ";
          const repeats = line === question || rest.length >= 2 && forms.some(form => prompt.includes(" " + form + " "));
          situation.toggleAttribute("data-repeat-cue", repeats);
        };
        new MutationObserver(syncSituation).observe(cue, { childList:true, characterData:true, subtree:true });
        syncSituation();
      }
    }
    // Older saved lessons render step labels themselves. Only match navigation,
    // never a score, table size, word goal or a fraction in the teaching material.
    const counters = "#phrase-count,#transition-step,#trace-counter,#writing-drill-step,#deck-progress,#reading-step,#listening-progress,#workbench-progress,#scene-worked-progress";
    for (const counter of document.querySelectorAll(counters)) {
      const sync = () => {
        const text = (counter.textContent ?? "").trim().replace(/[٠۰]/g, "0").replace(/[١۱]/g, "1");
        counter.toggleAttribute("data-single-step", /^(?:Review |Step |گام )?[01] *(?:\/|of|از) *1(?: answered)?$/i.test(text));
      };
      sync();
      new MutationObserver(sync).observe(counter, { childList: true, characterData: true, subtree: true });
    }
    for (const row of document.querySelectorAll("[data-any-scene] > [data-any-controls]")) {
      row.setAttribute("data-activity-region", "actions");
      if (row.children.length && !row.hasAttribute("role") && !row.hasAttribute("aria-label")) {
        row.setAttribute("role", "group");
        row.setAttribute("aria-label", row.closest("[lang]")?.getAttribute("lang") === "fa" ? "عملیات تمرین" : "Activity actions");
      }
    }
  });
  return { actionSelector, isCheckAction };
}

// Header actions use the original recipe control so old saved exercises keep their
// own reveal rules, state and feedback. No selectors or lesson HTML cross the port.
export function installHeaderHint(send: (kind: string, data: unknown) => void, record: () => void) {
  let activate = () => {};
  document.addEventListener("DOMContentLoaded", () => {
    const button = document.querySelector<HTMLButtonElement>(
      ".recipe button:is(#phrase-hint,#compose-hint,#lab-hint,#array-hint,[data-helper=hint])");
    if (!button) return;
    const available = () => button.isConnected && !button.disabled && !button.closest("[inert],[hidden],[aria-disabled=true]");
    const update = () => {
      const expanded = button.getAttribute("aria-expanded");
      send("hint-state", available() ? { expanded: expanded === null ? null : expanded === "true" } : null);
    };
    button.dataset.headerHint = "";
    const observer = new MutationObserver(update);
    for (let node: Element | null = button; node; node = node.parentElement) {
      observer.observe(node, { attributes: true, attributeFilter: ["hidden", "inert", "disabled", "aria-disabled", "aria-expanded"] });
    }
    activate = () => {
      if (!available()) return;
      if (button.getAttribute("aria-expanded") !== "true") record();
      button.click();
    };
    update();
  });
  return () => activate();
}
