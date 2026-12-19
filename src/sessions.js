const Sessions = {
  activeSession: null,
  celebrationTimeoutIds: [],

  async init() {
    const context = app.requireContext(false);
    console.log("Sessions.init() startar.");

    this.refreshDateInput(true);
    this.bindEvents();
    this.bindExerciseAutocomplete();
    this.renderPlanSelect();
    this.render();

    console.log("Sessions.init() klar.");
  },

  bindExerciseAutocomplete() {
    const nameInput =
      document.getElementById("sessionExerciseName");

    if (!nameInput) {
      throw new Error(
        "Övningsfältet för ett pågående pass kunde inte hittas."
      );
    }

    Exercises.attachAutocomplete(nameInput, {
      onSelect: exercise => {
        const personalBest = History.calculatePB().find(best => {
          return best.key === exercise.id ||
            Exercises.identityKey(best.exercise) ===
              Exercises.identityKey(exercise.name);
        });
        const weight = Number(personalBest?.weight || 0);
        this.setNewExerciseDefaultWeight(
          Number.isFinite(weight) && weight > 0 ? weight : 0,
          personalBest
        );
      },
      onInput: () => this.setNewExerciseDefaultWeight(0)
    });
  },

  setNewExerciseDefaultWeight(weight, personalBest = null) {
    this.newExerciseDefaultWeight = weight;

    document.querySelectorAll(
      "#sessionExerciseSets .session-new-set-weight"
    ).forEach(input => {
      input.value = String(weight);
    });

    const hint = document.getElementById("sessionExercisePbHint");
    if (hint) {
      hint.textContent = personalBest && weight > 0
        ? `Högsta registrerade: ${weight} kg × ${personalBest.reps} reps. Vikten är förvald men kan ändras.`
        : "";
    }
  },

  bindEvents() {
    const startSessionButton =
      document.getElementById("startSessionBtn");

    const saveSessionButton =
      document.getElementById("saveSessionBtn");

    const addExerciseButton =
      document.getElementById("addSessionExerciseBtn");

    const addSetButton =
      document.getElementById("addSessionExerciseSetBtn");

    const saveExerciseButton =
      document.getElementById("saveSessionExerciseBtn");

    const cancelExerciseButton =
      document.getElementById("cancelSessionExerciseBtn");

    if (
      !startSessionButton ||
      !saveSessionButton ||
      !addExerciseButton ||
      !addSetButton ||
      !saveExerciseButton ||
      !cancelExerciseButton
    ) {
      throw new Error(
        "En eller flera knappar för träningspasset kunde inte hittas."
      );
    }

    document.getElementById("sessionTrainingDate").onfocus = () => {
      this.refreshDateInput();
    };

    startSessionButton.onclick = () => {
      this.start();
    };

    saveSessionButton.onclick = () => {
      this.save();
    };

    addExerciseButton.onclick = () => {
      this.openExerciseForm();
    };

    addSetButton.onclick = () => {
      this.addExerciseSet();
    };

    saveExerciseButton.onclick = () => {
      this.saveExercise();
    };

    cancelExerciseButton.onclick = () => {
      this.closeExerciseForm();
    };
  },

  refreshDateInput(reset = false) {
    const input = document.getElementById("sessionTrainingDate");
    const today = utils.formatSwedishDate();

    input.max = today;
    if (reset || (!this.activeSession &&
        input.value === input.dataset.defaultDate)) {
      input.value = today;
    }
    input.dataset.defaultDate = today;
  },

  renderPlanSelect() {
    const select =
      document.getElementById("sessionPlanSelect");

    const startButton =
      document.getElementById("startSessionBtn");

    const plans = app.state.plans;

    if (!plans.length) {
      select.innerHTML =
        "<option>Skapa ett upplägg först</option>";

      startButton.disabled = true;
      return;
    }

    select.innerHTML = plans
      .map(plan => {
        return `
          <option value="${plan.id}">
            ${utils.escapeHtml(plan.name)}
          </option>
        `;
      })
      .join("");

    startButton.disabled = false;
  },

  start() {
    const select =
      document.getElementById("sessionPlanSelect");

    const selectedPlan = app.state.plans.find(plan => {
      return plan.id === select.value;
    });

    if (!selectedPlan) {
      alert("Välj ett giltigt upplägg.");
      return;
    }

    this.refreshDateInput();
    const dateInput = document.getElementById("sessionTrainingDate");
    const trainingDate = dateInput.value;

    if (!utils.isDateKey(trainingDate) ||
        trainingDate > utils.formatSwedishDate()) {
      alert("Välj ett giltigt träningsdatum som inte ligger i framtiden.");
      dateInput.focus();
      return;
    }

    this.activeSession = {
      id: utils.id(),
      planId: selectedPlan.id,
      planName: selectedPlan.name,
      date: trainingDate,

      exercises: selectedPlan.exercises.map(exercise => {
        return {
          id: utils.id(),
          templateExerciseId: exercise.id,
          exerciseId: exercise.exerciseId,
          name: exercise.name,
          createNew: false,
          done: false,

          sets: exercise.sets.map(set => {
            return {
              id: utils.id(),
              weight: set.weight,
              reps: set.reps
            };
          })
        };
      })
    };

    this.closeExerciseForm();
    this.render();
  },

  openExerciseForm() {
    if (!this.activeSession) {
      alert("Starta ett pass först.");
      return;
    }

    const form =
      document.getElementById("sessionExerciseForm");

    const nameInput =
      document.getElementById("sessionExerciseName");

    const setsContainer =
      document.getElementById("sessionExerciseSets");

    if (!form || !nameInput || !setsContainer) {
      console.error(
        "Formuläret för att lägga till övning saknas."
      );
      return;
    }

    Exercises.resetInput(nameInput);
    setsContainer.innerHTML = "";
    this.setNewExerciseDefaultWeight(0);

    this.addExerciseSet();

    form.classList.remove("hidden");
    nameInput.focus();
  },

  closeExerciseForm() {
    const form =
      document.getElementById("sessionExerciseForm");

    const nameInput =
      document.getElementById("sessionExerciseName");

    const setsContainer =
      document.getElementById("sessionExerciseSets");

    if (form) {
      form.classList.add("hidden");
    }

    if (nameInput) {
      Exercises.resetInput(nameInput);
    }

    if (setsContainer) {
      setsContainer.innerHTML = "";
    }
    this.setNewExerciseDefaultWeight(0);
  },

  addExerciseSet() {
    const setsContainer =
      document.getElementById("sessionExerciseSets");

    if (!setsContainer) {
      console.error(
        "Behållaren för övningens set saknas."
      );
      return;
    }

    const setIndex =
      setsContainer.querySelectorAll(".set-row").length;

    const setRow =
      document.createElement("div");

    setRow.className = "set-row";

    setRow.innerHTML = `
      <div class="set-index">
        ${setIndex + 1}
      </div>

      <input
        type="number"
        inputmode="decimal"
        class="session-new-set-weight"
        placeholder="Vikt"
        value="${this.newExerciseDefaultWeight || 0}"
        min="0"
        step="0.5"
      >

      <input
        type="number"
        inputmode="numeric"
        class="session-new-set-reps"
        placeholder="Reps"
        value="0"
        min="0"
        step="1"
      >
    `;

    setsContainer.appendChild(setRow);
  },

  saveExercise() {
    if (!this.activeSession) {
      alert("Det finns inget aktivt pass.");
      return;
    }

    const nameInput =
      document.getElementById("sessionExerciseName");

    const setsContainer =
      document.getElementById("sessionExerciseSets");

    if (!nameInput || !setsContainer) {
      console.error(
        "Formuläret för att lägga till övning saknas."
      );
      return;
    }

    const exerciseName = nameInput.value.trim();

    if (!exerciseName) {
      alert("Ange ett namn på övningen.");
      nameInput.focus();
      return;
    }

    const resolvedExercise = Exercises.resolveForSave({
      exerciseId: nameInput.dataset.exerciseId || null,
      name: exerciseName
    });

    if (!resolvedExercise) {
      nameInput.focus();
      return;
    }

    const weightInputs =
      setsContainer.querySelectorAll(
        ".session-new-set-weight"
      );

    const repsInputs =
      setsContainer.querySelectorAll(
        ".session-new-set-reps"
      );

    if (!weightInputs.length) {
      alert("Lägg till minst ett set.");
      return;
    }

    const sets = Array.from(weightInputs).map(
      (weightInput, index) => {
        return {
          id: utils.id(),
          weight: Number(weightInput.value || 0),
          reps: Number(repsInputs[index]?.value || 0)
        };
      }
    );

    this.activeSession.exercises.push({
      id: utils.id(),
      templateExerciseId: null,
      exerciseId: resolvedExercise.exerciseId,
      name: resolvedExercise.name,
      createNew: resolvedExercise.createNew,
      done: false,
      sets
    });

    this.closeExerciseForm();
    this.render();
  },

  toggleDone(exerciseIndex, isDone) {
    const exercise =
      this.activeSession?.exercises[exerciseIndex];

    if (!exercise) {
      return;
    }

    exercise.done = isDone;
    this.render();
  },

  updateSetWeight(exerciseIndex, setIndex, weight) {
    const set =
      this.activeSession
        ?.exercises[exerciseIndex]
        ?.sets[setIndex];

    if (set) {
      set.weight = Number(weight || 0);
    }
  },

  updateSetReps(exerciseIndex, setIndex, reps) {
    const set =
      this.activeSession
        ?.exercises[exerciseIndex]
        ?.sets[setIndex];

    if (set) {
      set.reps = Number(reps || 0);
    }
  },

  async save() {
    const context = app.requireContext(true);
    if (!this.activeSession) {
      alert("Det finns inget aktivt pass att spara.");
      return;
    }

    const completedExercises =
      this.activeSession.exercises.filter(exercise => {
        return exercise.done;
      });

    if (completedExercises.length === 0) {
      alert(
        "Markera minst en övning som genomförd innan du sparar passet."
      );

      return;
    }

    if (
      completedExercises.length <
      this.activeSession.exercises.length
    ) {
      const confirmed = confirm(
        `Du har markerat ${completedExercises.length} av ` +
        `${this.activeSession.exercises.length} övningar som genomförda. ` +
        "Endast de genomförda övningarna sparas. Vill du fortsätta?"
      );

      if (!confirmed) {
        return;
      }
    }

    const saveButton =
      document.getElementById("saveSessionBtn");

    saveButton.disabled = true;
    saveButton.textContent = "Sparar...";

    try {
      const savedSession = this.activeSession;
      const previousPersonalBests = History.calculatePB();

      await Storage.saveSession(savedSession);
      app.assertCurrent(context);

      await Exercises.reload().catch(error => {
        if (app.isStale(error, context)) return;
        console.error("Övningsbanken kunde inte laddas om:", error);
      });
      app.assertCurrent(context);

      await History.load();
      app.assertCurrent(context);
      History.render();
      History.renderPB();

      if (window.Statistics) {
        Statistics.refresh();
      }

      const newPersonalBests = History.findNewPersonalBests(
        previousPersonalBests,
        completedExercises
      );

      const exerciseCount = completedExercises.length;

      const setCount = completedExercises.reduce(
        (total, exercise) => {
          return total + exercise.sets.length;
        },
        0
      );

      this.activeSession = null;
      this.refreshDateInput(true);
      this.closeExerciseForm();
      this.render();

      const confirmation =
        document.getElementById("saveConfirmation");

      confirmation.innerHTML = `
        <strong>Pass sparat ✅</strong>

        <p class="muted">
          Genomförda övningar: ${exerciseCount}<br>
          Totalt antal set: ${setCount}<br>
          Datum: ${utils.escapeHtml(savedSession.date)}
        </p>
      `;

      confirmation.classList.remove("hidden");

      if (newPersonalBests.length > 0) {
        this.showPersonalBestCelebration(newPersonalBests);
      }

      console.log("Sessions.save(): passet sparades.");
    } catch (error) {
      if (app.isStale(error, context)) return;
      console.error("Sessions.save() misslyckades:", error);

      alert(
        `Kunde inte spara passet: ${error.message}`
      );
    } finally {
      if (!app.isCurrent(context)) return;
      saveButton.disabled = false;
      saveButton.textContent = "Spara pass";
    }
  },

  showPersonalBestCelebration(personalBests) {
    this.celebrationTimeoutIds.forEach(timeoutId => {
      window.clearTimeout(timeoutId);
    });

    this.celebrationTimeoutIds = [];

    document.querySelector(".pb-celebration")?.remove();

    const celebration = document.createElement("div");
    celebration.className = "pb-celebration";
    celebration.setAttribute("role", "status");
    celebration.setAttribute("aria-live", "polite");

    const confetti = document.createElement("div");
    confetti.className = "pb-confetti";
    confetti.setAttribute("aria-hidden", "true");

    const colors = [
      "#2563eb",
      "#60a5fa",
      "#facc15",
      "#22c55e",
      "#f97316",
      "#ec4899"
    ];

    for (let index = 0; index < 42; index += 1) {
      const piece = document.createElement("span");
      piece.className = "pb-confetti-piece";
      piece.style.setProperty(
        "--confetti-left",
        `${(index * 37) % 101}%`
      );
      piece.style.setProperty(
        "--confetti-delay",
        `${(index % 9) * 0.07}s`
      );
      piece.style.setProperty(
        "--confetti-duration",
        `${2.4 + (index % 6) * 0.14}s`
      );
      piece.style.setProperty(
        "--confetti-drift",
        `${((index % 7) - 3) * 14}px`
      );
      piece.style.setProperty(
        "--confetti-rotation",
        `${360 + (index % 5) * 90}deg`
      );
      piece.style.setProperty(
        "--confetti-color",
        colors[index % colors.length]
      );
      confetti.appendChild(piece);
    }

    const card = document.createElement("div");
    card.className = "pb-celebration-card";

    const icon = document.createElement("span");
    icon.className = "pb-celebration-icon";
    icon.setAttribute("aria-hidden", "true");
    icon.textContent = "🏆";

    const title = document.createElement("strong");
    title.className = "pb-celebration-title";
    title.textContent = personalBests.length === 1
      ? "Nytt personbästa!"
      : "Nya personbästa!";

    const results = document.createElement("div");
    results.className = "pb-celebration-results";

    personalBests.forEach(personalBest => {
      const result = document.createElement("div");
      result.className = "pb-celebration-result";

      const exerciseName = document.createElement("span");
      exerciseName.textContent = personalBest.exercise;

      const lift = document.createElement("strong");
      lift.textContent =
        `${personalBest.weight} kg × ${personalBest.reps}`;

      result.append(exerciseName, lift);
      results.appendChild(result);
    });

    card.append(icon, title, results);
    celebration.append(confetti, card);
    document.body.appendChild(celebration);

    this.celebrationTimeoutIds.push(
      window.setTimeout(() => {
        celebration.classList.add("is-leaving");
      }, 3600),
      window.setTimeout(() => {
        celebration.remove();
        this.celebrationTimeoutIds = [];
      }, 4000)
    );
  },

  render() {
    const card =
      document.getElementById("activeSessionCard");

    document.getElementById("sessionTrainingDate").disabled =
      Boolean(this.activeSession);

    if (!this.activeSession) {
      card.classList.add("hidden");
      return;
    }

    card.classList.remove("hidden");

    document.getElementById(
      "activeSessionTitle"
    ).textContent = this.activeSession.planName;

    document.getElementById(
      "activeSessionDate"
    ).textContent = this.activeSession.date;

    const completedCount =
      this.activeSession.exercises.filter(exercise => {
        return exercise.done;
      }).length;

    document.getElementById(
      "sessionProgress"
    ).textContent =
      `${completedCount}/${this.activeSession.exercises.length} klara`;

    const exercisesHtml =
      this.activeSession.exercises
        .map((exercise, exerciseIndex) => {
          const setsHtml = exercise.sets
            .map((set, setIndex) => {
              return `
                <div class="set-row">
                  <div class="set-index">
                    ${setIndex + 1}
                  </div>

                  <input
                    type="number"
                    inputmode="decimal"
                    value="${utils.escapeHtml(set.weight)}"
                    oninput="
                      Sessions.updateSetWeight(
                        ${exerciseIndex},
                        ${setIndex},
                        this.value
                      )
                    "
                  >

                  <input
                    type="number"
                    inputmode="numeric"
                    value="${utils.escapeHtml(set.reps)}"
                    oninput="
                      Sessions.updateSetReps(
                        ${exerciseIndex},
                        ${setIndex},
                        this.value
                      )
                    "
                  >
                </div>
              `;
            })
            .join("");

          return `
            <div class="session-exercise ${
              exercise.done ? "done" : ""
            }">
              <div class="exercise-header">
                <label class="checkbox-row">
                  <input
                    type="checkbox"
                    ${exercise.done ? "checked" : ""}
                    onchange="
                      Sessions.toggleDone(
                        ${exerciseIndex},
                        this.checked
                      )
                    "
                  >

                  <span>
                    <strong>
                      ${utils.escapeHtml(exercise.name)}
                    </strong>
                  </span>
                </label>
              </div>

              ${setsHtml}
            </div>
          `;
        })
        .join("");

    document.getElementById(
      "activeExercises"
    ).innerHTML = exercisesHtml;
  }
};

window.Sessions = Sessions;
