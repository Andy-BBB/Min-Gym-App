const Plans = {
  draft: null,
  archivedPlans: [],
  archiveView: false,
  archiveBusy: false,

  async init() {
    const context = app.requireContext(false);
    console.log("Plans.init() startar.");

    this.resetDraft();
    this.archivedPlans = [];
    this.archiveView = false;
    this.archiveBusy = false;
    this.bindEvents();

    await this.load();
      app.assertCurrent(context);

    this.renderEditor();
    this.renderDraft();
    this.render();

    console.log("Plans.init() klar.");
  },

  bindEvents() {
    const addExerciseButton = document.getElementById("addExerciseBtn");
    const savePlanButton = document.getElementById("savePlanBtn");
    const cancelEditButton = document.getElementById("cancelEditBtn");

    if (
      !addExerciseButton ||
      !savePlanButton ||
      !cancelEditButton
    ) {
      throw new Error(
        "Formuläret för träningsupplägg kunde inte hittas."
      );
    }

    addExerciseButton.onclick = () => {
      this.addExercise();
    };

    savePlanButton.onclick = () => {
      if (this.draft.id) {
        this.update();
      } else {
        this.create();
      }
    };

    cancelEditButton.onclick = () => {
      this.cancelEdit();
    };
  },

  createEmptyPlan() {
    return {
      id: null,
      name: "",
      exercises: []
    };
  },

  createEmptySet() {
    return {
      id: utils.id(),
      weight: "",
      reps: ""
    };
  },

  resetDraft() {
    this.draft = this.createEmptyPlan();
  },

  addExercise() {
    this.draft.exercises.push({
      id: utils.id(),
      exerciseId: null,
      name: "",
      createNew: false,
      sets: [this.createEmptySet()]
    });

    this.renderDraft();
  },

  removeExercise(exerciseIndex) {
    this.draft.exercises.splice(exerciseIndex, 1);
    this.renderDraft();
  },

  moveExercise(exerciseIndex, direction) {
    const exercises = this.draft.exercises;
    const targetIndex = exerciseIndex + direction;

    if (
      !Number.isInteger(exerciseIndex) ||
      ![-1, 1].includes(direction) ||
      targetIndex < 0 ||
      targetIndex >= exercises.length
    ) {
      return;
    }

    [exercises[exerciseIndex], exercises[targetIndex]] =
      [exercises[targetIndex], exercises[exerciseIndex]];

    this.renderDraft();
  },

  addSet(exerciseIndex) {
    const exercise = this.draft.exercises[exerciseIndex];

    if (!exercise) {
      return;
    }

    exercise.sets.push(this.createEmptySet());
    this.renderDraft();
  },

  removeSet(exerciseIndex, setIndex) {
    const exercise = this.draft.exercises[exerciseIndex];

    if (!exercise) {
      return;
    }

    exercise.sets.splice(setIndex, 1);

    if (exercise.sets.length === 0) {
      exercise.sets.push(this.createEmptySet());
    }

    this.renderDraft();
  },

  updateExerciseName(exerciseIndex, name) {
    const exercise = this.draft.exercises[exerciseIndex];

    if (exercise) {
      exercise.name = name;
      exercise.exerciseId = null;
      exercise.createNew = false;
    }
  },

  selectExercise(exerciseIndex, selectedExercise) {
    const exercise = this.draft.exercises[exerciseIndex];

    if (!exercise || !selectedExercise) {
      return;
    }

    exercise.exerciseId = selectedExercise.id;
    exercise.name = selectedExercise.name;
    exercise.createNew = false;
  },

  updateSetWeight(exerciseIndex, setIndex, weight) {
    const set =
      this.draft.exercises[exerciseIndex]?.sets[setIndex];

    if (set) {
      set.weight = weight;
    }
  },

  updateSetReps(exerciseIndex, setIndex, reps) {
    const set =
      this.draft.exercises[exerciseIndex]?.sets[setIndex];

    if (set) {
      set.reps = reps;
    }
  },

  getPlanFromForm() {
    const planNameInput =
      document.getElementById("planName");

    const planName = planNameInput.value.trim();

    if (!planName) {
      alert("Skriv ett namn på upplägget.");
      return null;
    }

    const exercises = [];

    for (const exercise of this.draft.exercises) {
      const name = String(exercise.name || "").trim();

      const sets = exercise.sets
        .filter(set => {
          return (
            String(set.weight ?? "") !== "" ||
            String(set.reps ?? "") !== ""
          );
        })
        .map(set => ({
          weight: Number(set.weight || 0),
          reps: Number(set.reps || 0)
        }));

      if (!name || !sets.length) {
        continue;
      }

      const resolvedExercise = Exercises.resolveForSave({
        exerciseId: exercise.exerciseId,
        name
      });

      if (!resolvedExercise) {
        return null;
      }

      exercises.push({
        ...resolvedExercise,
        sets
      });
    }

    if (exercises.length === 0) {
      alert(
        "Lägg till minst en övning med minst ett set."
      );

      return null;
    }

    return {
      id: this.draft.id,
      name: planName,
      exercises
    };
  },

  async load() {
    const context = app.requireContext(false);
    try {
      const loadedPlans = await Storage.loadPlans(false);
      app.assertCurrent(context);
      const archivedPlans = await Storage.loadPlans(true);
      app.assertCurrent(context);

      app.state.plans = loadedPlans;
      this.archivedPlans = archivedPlans;

      console.log(
        `Plans.load(): ${loadedPlans.length} upplägg hämtades.`
      );

      return loadedPlans;
    } catch (error) {
      if (app.isStale(error, context)) throw error;
      console.error("Plans.load() misslyckades:", error);
      throw error;
    }
  },

  showArchiveView(showArchived) {
    this.archiveView = Boolean(showArchived);
    this.render();
  },

  async setArchived(planId, archived) {
    if (this.archiveBusy) return;
    const context = app.requireContext(true);
    const source = archived ? app.state.plans : this.archivedPlans;
    const plan = source.find(item => item.id === planId);

    if (!plan) {
      alert("Upplägget kunde inte hittas. Ladda om sidan.");
      return;
    }

    this.archiveBusy = true;
    try {
      await Storage.setPlanArchived(planId, archived);
      app.assertCurrent(context);

      if (archived && this.draft?.id === planId) {
        this.cancelEdit();
      }

      await this.load();
      app.assertCurrent(context);
      Sessions.renderPlanSelect();
      this.render();
    } catch (error) {
      if (app.isStale(error, context)) return;
      console.error("Plans.setArchived() misslyckades:", error);
      alert(`Kunde inte ${archived ? "arkivera" : "återställa"} upplägget: ${error.message}`);
    } finally {
      this.archiveBusy = false;
    }
  },

  async create() {
    const plan = this.getPlanFromForm();

    if (!plan) {
      return;
    }

    await this.savePlan(plan, "Plans.create()");
  },

  edit(planId) {
    const plan = app.state.plans.find(item => {
      return item.id === planId;
    });

    if (!plan) {
      alert("Upplägget kunde inte hittas.");
      return;
    }

    this.draft = utils.clone(plan);

    const planNameInput =
      document.getElementById("planName");

    planNameInput.value = this.draft.name;

    this.renderEditor();
    this.renderDraft();

    window.scrollTo({
      top: 0,
      behavior: "smooth"
    });
  },

  async update() {
    const plan = this.getPlanFromForm();

    if (!plan) {
      return;
    }

    if (!plan.id) {
      alert("Upplägget som ska redigeras saknar id.");
      return;
    }

    await this.savePlan(plan, "Plans.update()");
  },

  async savePlan(plan, logName) {
    const context = app.requireContext(true);
    const savePlanButton =
      document.getElementById("savePlanBtn");

    savePlanButton.disabled = true;
    savePlanButton.textContent = "Sparar...";

    try {
      await Storage.savePlan(plan);
      app.assertCurrent(context);

      await Exercises.reload().catch(error => {
        if (app.isStale(error, context)) return;
        console.error("Övningsbanken kunde inte laddas om:", error);
      });
      app.assertCurrent(context);

      this.resetDraft();

      document.getElementById("planName").value = "";

      await this.load();
      app.assertCurrent(context);

      this.renderEditor();
      this.renderDraft();
      this.render();

      console.log(`${logName}: upplägget sparades.`);
    } catch (error) {
      if (app.isStale(error, context)) return;
      console.error(`${logName} misslyckades:`, error);

      alert(
        `Kunde inte spara upplägget: ${error.message}`
      );
    } finally {
      if (!app.isCurrent(context)) return;
      savePlanButton.disabled = false;
      this.renderEditor();
    }
  },

  cancelEdit() {
    this.resetDraft();

    document.getElementById("planName").value = "";

    this.renderEditor();
    this.renderDraft();
  },

async delete(planId) {
    const context = app.requireContext(true);
    const plan = this.archivedPlans.find(item => item.id === planId);

    if (!plan) {
      alert("Upplägget är inte arkiverat. Arkivera det först.");
      return;
    }

    const confirmed = confirm(
      `Radera det arkiverade upplägget "${plan.name}" permanent? Detta går inte att ångra. Tidigare träningspass behålls.`
    );
    if (!confirmed) return;

    try {
      await Storage.deletePlan(planId);
      app.assertCurrent(context);
      await this.load();
      app.assertCurrent(context);
      Sessions.renderPlanSelect();
      this.render();
    } catch (error) {
      if (app.isStale(error, context)) return;
      console.error("Plans.delete() misslyckades:", error);
      alert(`Kunde inte radera upplägget: ${error.message}`);
    }
  },

  renderEditor() {
    const title =
      document.getElementById("planEditorTitle");

    const help =
      document.getElementById("planEditorHelp");

    const saveButton =
      document.getElementById("savePlanBtn");

    const cancelButton =
      document.getElementById("cancelEditBtn");

    const isEditing = Boolean(this.draft?.id);

    if (isEditing) {
      title.textContent = "Redigera upplägg";

      help.innerHTML = `
        <span class="editing-badge">
          Redigerar standardupplägg
        </span>
        <br>
        Historiken påverkas inte.
      `;

      saveButton.textContent = "Spara ändringar";
      cancelButton.classList.remove("hidden");
    } else {
      title.textContent = "Skapa upplägg";

      help.textContent =
        "Här administrerar du dina standardupplägg.";

      saveButton.textContent = "Spara upplägg";
      cancelButton.classList.add("hidden");
    }
  },

  renderDraft() {
    const exerciseEditor =
      document.getElementById("exerciseEditor");

    exerciseEditor.innerHTML = this.draft.exercises
      .map((exercise, exerciseIndex) => {
        const setsHtml = exercise.sets
          .map((set, setIndex) => `
            <div class="set-row">
              <div class="set-index">
                ${setIndex + 1}
              </div>

              <input
                type="number"
                inputmode="decimal"
                value="${utils.escapeHtml(set.weight)}"
                placeholder="kg"
                oninput="
                  Plans.updateSetWeight(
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
                placeholder="reps"
                oninput="
                  Plans.updateSetReps(
                    ${exerciseIndex},
                    ${setIndex},
                    this.value
                  )
                "
              >

              <button
                class="danger"
                onclick="
                  Plans.removeSet(
                    ${exerciseIndex},
                    ${setIndex}
                  )
                "
              >
                ×
              </button>
            </div>
          `)
          .join("");

        return `
          <div class="exercise-editor">
            <div class="exercise-name-row">
              <div>
                <label>Övning</label>

                <input
                  class="plan-exercise-name"
                  data-exercise-index="${exerciseIndex}"
                  value="${utils.escapeHtml(exercise.name)}"
                  placeholder="Börja skriva en övning"
                >
              </div>

              <div class="exercise-editor-actions">
                <button
                  type="button"
                  class="secondary exercise-order-button"
                  aria-label="Flytta övningen upp"
                  title="Flytta upp"
                  onclick="Plans.moveExercise(${exerciseIndex}, -1)"
                  ${exerciseIndex === 0 ? "disabled" : ""}
                >
                  &#8593;
                </button>

                <button
                  type="button"
                  class="secondary exercise-order-button"
                  aria-label="Flytta övningen ned"
                  title="Flytta ned"
                  onclick="Plans.moveExercise(${exerciseIndex}, 1)"
                  ${
                    exerciseIndex === this.draft.exercises.length - 1
                      ? "disabled"
                      : ""
                  }
                >
                  &#8595;
                </button>

                <button
                  type="button"
                  class="danger"
                  onclick="
                    Plans.removeExercise(${exerciseIndex})
                  "
                >
                  Ta bort
                </button>
              </div>
            </div>

            ${setsHtml}

            <button
              class="secondary full"
              onclick="Plans.addSet(${exerciseIndex})"
            >
              + Lägg till set
            </button>
          </div>
        `;
      })
      .join("");

    exerciseEditor
      .querySelectorAll(".plan-exercise-name")
      .forEach(input => {
        const exerciseIndex = Number(input.dataset.exerciseIndex);
        const exercise = this.draft.exercises[exerciseIndex];

        if (exercise?.exerciseId) {
          input.dataset.exerciseId = exercise.exerciseId;
        }

        Exercises.attachAutocomplete(input, {
          onInput: value => {
            this.updateExerciseName(exerciseIndex, value);
          },
          onSelect: selectedExercise => {
            this.selectExercise(exerciseIndex, selectedExercise);
          }
        });
      });
  },

  render() {
    const plansList = document.getElementById("plansList");
    const activeTab = document.getElementById("activePlansTab");
    const archivedTab = document.getElementById("archivedPlansTab");

    if (!plansList || !activeTab || !archivedTab) {
      console.error("Plans.render(): Arkivgränssnittet saknas.");
      return;
    }

    const plans = this.archiveView ? this.archivedPlans : app.state.plans;
    activeTab.textContent = `Aktiva (${app.state.plans.length})`;
    archivedTab.textContent = `Arkiverade (${this.archivedPlans.length})`;
    activeTab.setAttribute("aria-selected", String(!this.archiveView));
    archivedTab.setAttribute("aria-selected", String(this.archiveView));
    activeTab.classList.toggle("selected", !this.archiveView);
    archivedTab.classList.toggle("selected", this.archiveView);

    if (plans.length === 0) {
      plansList.innerHTML = this.archiveView
        ? '<div class="empty">Inga arkiverade upplägg ännu.</div>'
        : '<div class="empty">Inga aktiva upplägg. Skapa ett nytt eller återställ ett arkiverat.</div>';
      return;
    }

    plansList.innerHTML = plans.map(plan => {
      const exerciseCount = plan.exercises.length;
      const setCount = plan.exercises.reduce(
        (total, exercise) => total + exercise.sets.length, 0
      );
      const exercisesHtml = plan.exercises.map(exercise => `
        <div class="plan-exercise-line">
          <span>${utils.escapeHtml(exercise.name)}</span>
          <span>${exercise.sets.length} set</span>
        </div>
      `).join("");

      const actionsHtml = this.archiveView
        ? `
          <button type="button" class="secondary"
            onclick="Plans.setArchived('${plan.id}', false)">Återställ</button>
          <button type="button" class="danger"
            onclick="Plans.delete('${plan.id}')">Radera permanent</button>
        `
        : `
          <button type="button" class="secondary"
            onclick="Plans.edit('${plan.id}')">Redigera</button>
          <button type="button" class="secondary"
            onclick="Plans.setArchived('${plan.id}', true)">Arkivera</button>
        `;

      return `
        <div class="plan-item">
          <div class="exercise-header">
            <div>
              <h3>${utils.escapeHtml(plan.name)}</h3>
              <p class="plan-summary">${exerciseCount} övningar · ${setCount} set</p>
            </div>
            <div class="plan-actions">${actionsHtml}</div>
          </div>
          <div class="plan-exercises">${exercisesHtml}</div>
        </div>
      `;
    }).join("");
  }
};

window.Plans = Plans;
