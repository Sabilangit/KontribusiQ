(() => {
  const year = document.getElementById("year");
  if (year) {
    year.textContent = String(new Date().getFullYear());
  }

  const menuToggle = document.getElementById("menuToggle");
  const navLinks = document.getElementById("navLinks");

  if (menuToggle && navLinks) {
    const menuLabel = menuToggle.querySelector(".sr-only");
    const nav = menuToggle.closest(".nav");

    const setMenuOpen = (isOpen) => {
      menuToggle.setAttribute("aria-expanded", String(isOpen));
      navLinks.dataset.open = String(isOpen);
      if (menuLabel) {
        menuLabel.textContent = isOpen ? "Tutup menu" : "Buka menu";
      }
    };

    menuToggle.addEventListener("click", () => {
      setMenuOpen(menuToggle.getAttribute("aria-expanded") !== "true");
    });

    navLinks.addEventListener("click", (event) => {
      if (event.target instanceof Element && event.target.closest("a")) {
        setMenuOpen(false);
      }
    });

    document.addEventListener("click", (event) => {
      if (
        menuToggle.getAttribute("aria-expanded") === "true" &&
        nav &&
        event.target instanceof Node &&
        !nav.contains(event.target)
      ) {
        setMenuOpen(false);
      }
    });

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && menuToggle.getAttribute("aria-expanded") === "true") {
        setMenuOpen(false);
        menuToggle.focus();
      }
    });

    if (typeof window.matchMedia === "function") {
      const desktopNav = window.matchMedia("(min-width: 768px)");
      const closeMenuOnDesktop = (event) => {
        if (event.matches) {
          setMenuOpen(false);
        }
      };

      if (desktopNav.addEventListener) {
        desktopNav.addEventListener("change", closeMenuOnDesktop);
      } else if (desktopNav.addListener) {
        desktopNav.addListener(closeMenuOnDesktop);
      }
    }
  }

  const sectionNavLinks = Array.from(document.querySelectorAll(".site-header .nav-link[href^='#']"));
  const navSections = sectionNavLinks
    .map((link) => document.getElementById(link.hash.slice(1)))
    .filter(Boolean);

  if (typeof window.IntersectionObserver === "function" && navSections.length > 0) {
    const setCurrentSection = (sectionId) => {
      sectionNavLinks.forEach((link) => {
        if (link.hash === `#${sectionId}`) {
          link.setAttribute("aria-current", "location");
        } else {
          link.removeAttribute("aria-current");
        }
      });
    };

    const sectionObserver = new IntersectionObserver((entries) => {
      const current = entries
        .filter((entry) => entry.isIntersecting)
        .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
      if (current) {
        setCurrentSection(current.target.id);
      }
    }, { rootMargin: "-20% 0px -65% 0px", threshold: 0 });

    navSections.forEach((section) => sectionObserver.observe(section));
  }

  const preview = document.querySelector("[data-preview]");
  if (preview) {
    const tablist = preview.querySelector("[data-preview-controls]");
    const tabs = tablist ? Array.from(tablist.querySelectorAll('[role="tab"]')) : [];
    const panels = tabs.map((tab) => {
      const panel = document.getElementById(tab.getAttribute("aria-controls"));
      return panel && preview.contains(panel) ? panel : null;
    });

    if (tablist && tabs.length > 0 && panels.every(Boolean)) {
      const setActiveTab = (nextIndex, moveFocus) => {
        const activeIndex = (nextIndex + tabs.length) % tabs.length;
        tabs.forEach((tab, index) => {
          const isActive = index === activeIndex;
          tab.setAttribute("aria-selected", String(isActive));
          tab.tabIndex = isActive ? 0 : -1;
          panels[index].hidden = !isActive;
        });

        if (moveFocus) {
          tabs[activeIndex].focus();
        }
      };

      const selectedIndex = tabs.findIndex((tab) => tab.getAttribute("aria-selected") === "true");
      setActiveTab(selectedIndex >= 0 ? selectedIndex : 0, false);
      preview.dataset.tabsReady = "true";
      tablist.hidden = false;

      tablist.addEventListener("click", (event) => {
        if (!(event.target instanceof Element)) {
          return;
        }
        const tab = event.target.closest('[role="tab"]');
        const index = tabs.indexOf(tab);
        if (index >= 0) {
          setActiveTab(index, false);
        }
      });

      tablist.addEventListener("keydown", (event) => {
        const currentTab = event.target instanceof Element
          ? event.target.closest('[role="tab"]')
          : null;
        const index = tabs.indexOf(currentTab);
        if (index < 0) {
          return;
        }

        if (event.key === "ArrowRight") {
          event.preventDefault();
          setActiveTab(index + 1, true);
        } else if (event.key === "ArrowLeft") {
          event.preventDefault();
          setActiveTab(index - 1, true);
        } else if (event.key === "Home") {
          event.preventDefault();
          setActiveTab(0, true);
        } else if (event.key === "End") {
          event.preventDefault();
          setActiveTab(tabs.length - 1, true);
        }
      });
    }

    const contributionControls = preview.querySelector("[data-contribution-controls]");
    const contributionSummary = preview.querySelector("[data-contribution-summary]");
    const contributionRows = Array.from(preview.querySelectorAll("tr[data-contribution-member]"));

    if (contributionControls && contributionSummary && contributionRows.length > 1) {
      const members = contributionRows.map((row) => ({
        key: row.dataset.contributionMember,
        label: row.dataset.contributionLabel,
        row,
        parts: Array.from(row.querySelectorAll(".score-parts dd"), (value) => value.textContent.trim()),
        total: row.querySelector(".score-total dd")?.textContent.trim() || ""
      }));

      if (members.every((member) => member.key && member.label && member.parts.length === 3 && member.total)) {
        const buttons = members.map((member) => {
          const button = document.createElement("button");
          button.type = "button";
          button.className = "contribution-choice";
          button.dataset.contributionChoice = member.key;
          button.setAttribute("aria-pressed", "false");
          button.tabIndex = -1;
          button.textContent = member.label;
          contributionControls.append(button);
          return button;
        });

        const selectMember = (activeIndex) => {
          const active = members[activeIndex];
          buttons.forEach((button, index) => {
            const isActive = index === activeIndex;
            button.setAttribute("aria-pressed", String(isActive));
            button.tabIndex = isActive ? 0 : -1;
            members[index].row.dataset.contributionSelected = String(isActive);
          });
          contributionSummary.textContent =
            `${active.label}: tugas ${active.parts[0]}, ketepatan waktu ${active.parts[1]}, ` +
            `penilaian rekan ${active.parts[2]}, skor total ${active.total}. Data ilustratif.`;
        };

        contributionControls.addEventListener("click", (event) => {
          if (!(event.target instanceof Element)) {
            return;
          }
          const button = event.target.closest("button[data-contribution-choice]");
          const index = buttons.indexOf(button);
          if (index >= 0) {
            selectMember(index);
          }
        });

        contributionControls.addEventListener("keydown", (event) => {
          const currentButton = event.target instanceof Element
            ? event.target.closest("button[data-contribution-choice]")
            : null;
          const index = buttons.indexOf(currentButton);
          if (index < 0) {
            return;
          }

          let nextIndex = index;
          if (event.key === "ArrowRight" || event.key === "ArrowDown") {
            nextIndex = (index + 1) % buttons.length;
          } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
            nextIndex = (index - 1 + buttons.length) % buttons.length;
          } else if (event.key === "Home") {
            nextIndex = 0;
          } else if (event.key === "End") {
            nextIndex = buttons.length - 1;
          } else {
            return;
          }

          event.preventDefault();
          selectMember(nextIndex);
          buttons[nextIndex].focus();
        });

        selectMember(0);
        contributionControls.hidden = false;
      }
    }
  }

  const trailFallback = document.querySelector("[data-trail-fallback]");
  const trailInteractive = document.querySelector("[data-trail-interactive]");

  if (trailFallback && trailInteractive) {
    const steps = Array.from(trailFallback.querySelectorAll(":scope > li"));
    const controls = trailInteractive.querySelector("[data-trail-controls]");
    const title = trailInteractive.querySelector("[data-trail-title]");
    const copy = trailInteractive.querySelector("[data-trail-copy]");
    const artifact = trailInteractive.querySelector("[data-trail-artifact]");
    const detail = trailInteractive.querySelector("#trail-detail");
    const moveButtons = Array.from(trailInteractive.querySelectorAll("[data-trail-move]"));

    if (steps.length > 0 && controls && title && copy && artifact && detail && moveButtons.length === 2) {
      const stepData = steps.map((step) => ({
        title: step.querySelector("h4")?.textContent.trim() || "",
        copy: step.querySelector("[data-trail-copy]")?.textContent.trim() || "",
        artifact: step.dataset.trailArtifact || ""
      }));

      if (stepData.every((step) => step.title && step.copy && step.artifact)) {
        const buttons = stepData.map((step, index) => {
          const button = document.createElement("button");
          button.type = "button";
          button.className = "trail-step";
          button.dataset.trailStep = String(index);
          button.setAttribute("aria-controls", detail.id);
          button.setAttribute("aria-pressed", "false");

          const number = document.createElement("span");
          number.className = "trail-step-number";
          number.textContent = String(index + 1).padStart(2, "0");

          const label = document.createElement("span");
          label.textContent = step.title;
          button.append(number, label);
          controls.append(button);
          return button;
        });

        let activeStep = 0;
        const renderStep = (index) => {
          activeStep = Math.max(0, Math.min(index, stepData.length - 1));
          buttons.forEach((button, buttonIndex) => {
            const isActive = buttonIndex === activeStep;
            button.setAttribute("aria-pressed", String(isActive));
            button.tabIndex = isActive ? 0 : -1;
          });
          title.textContent = stepData[activeStep].title;
          copy.textContent = stepData[activeStep].copy;
          artifact.textContent = stepData[activeStep].artifact;
          moveButtons.forEach((button) => {
            const direction = Number(button.dataset.trailMove);
            button.disabled = activeStep + direction < 0 || activeStep + direction >= stepData.length;
          });
        };

        controls.addEventListener("click", (event) => {
          if (!(event.target instanceof Element)) {
            return;
          }
          const button = event.target.closest("button[data-trail-step]");
          const index = buttons.indexOf(button);
          if (index >= 0) {
            renderStep(index);
          }
        });

        controls.addEventListener("keydown", (event) => {
          const currentButton = event.target instanceof Element
            ? event.target.closest("button[data-trail-step]")
            : null;
          const index = buttons.indexOf(currentButton);
          if (index < 0) {
            return;
          }

          let nextIndex = index;
          if (event.key === "ArrowRight" || event.key === "ArrowDown") {
            nextIndex = Math.min(index + 1, buttons.length - 1);
          } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
            nextIndex = Math.max(index - 1, 0);
          } else if (event.key === "Home") {
            nextIndex = 0;
          } else if (event.key === "End") {
            nextIndex = buttons.length - 1;
          } else {
            return;
          }

          event.preventDefault();
          renderStep(nextIndex);
          buttons[nextIndex].focus();
        });

        trailInteractive.addEventListener("click", (event) => {
          if (!(event.target instanceof Element)) {
            return;
          }
          const button = event.target.closest("[data-trail-move]");
          if (!button || button.disabled) {
            return;
          }
          renderStep(activeStep + Number(button.dataset.trailMove));
          buttons[activeStep].focus();
        });

        renderStep(0);
        trailFallback.hidden = true;
        trailInteractive.hidden = false;
      }
    }
  }

  const memberControls = document.querySelector("[data-member-controls]");
  const memberSummary = document.querySelector("[data-member-summary]");
  const memberRecords = document.querySelector("[data-member-records]");

  if (memberControls && memberSummary && memberRecords) {
    const records = Array.from(memberRecords.querySelectorAll("li[data-member-key]"));
    const members = records.map((record) => ({
      key: record.dataset.memberKey,
      label: record.dataset.memberLabel,
      record
    })).filter((member) => member.key && member.label);

    if (members.length > 1) {
      const buttons = members.map((member) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "member-choice";
        button.dataset.memberKey = member.key;
        button.setAttribute("aria-pressed", "false");
        button.textContent = member.label;
        memberControls.append(button);
        return button;
      });

      const selectMember = (activeIndex) => {
        const active = members[activeIndex];
        buttons.forEach((button, index) => {
          button.setAttribute("aria-pressed", String(index === activeIndex));
          members[index].record.hidden = index !== activeIndex;
        });

        const task = active.record.querySelector(".record-name h4");
        const weight = active.record.querySelector(".record-weight strong");
        const status = active.record.querySelector(".task-state");
        memberSummary.textContent = task && weight && status
          ? `${active.label}: ${task.textContent.trim()}. Bobot ${weight.textContent.trim()}; status ${status.textContent.trim()}. Data ilustratif.`
          : `${active.label} dipilih. Data ilustratif.`;
      };

      memberControls.hidden = false;
      memberControls.addEventListener("click", (event) => {
        if (!(event.target instanceof Element)) {
          return;
        }
        const button = event.target.closest("button[data-member-key]");
        const index = buttons.indexOf(button);
        if (index >= 0) {
          selectMember(index);
        }
      });
      selectMember(0);
    }
  }

  const workflowFallback = document.querySelector("[data-workflow-fallback]");
  const workflowInteractive = document.querySelector("[data-workflow-interactive]");

  if (workflowFallback && workflowInteractive) {
    const steps = Array.from(workflowFallback.querySelectorAll(":scope > li"));
    const controls = workflowInteractive.querySelector("[data-workflow-controls]");
    const title = workflowInteractive.querySelector("[data-workflow-title]");
    const copy = workflowInteractive.querySelector("[data-workflow-copy]");
    const artifact = workflowInteractive.querySelector("[data-workflow-artifact]");
    const detail = workflowInteractive.querySelector("#workflow-detail");
    const moveButtons = Array.from(workflowInteractive.querySelectorAll("[data-workflow-move]"));

    if (steps.length > 0 && controls && title && copy && artifact && detail && moveButtons.length === 2) {
      const stepData = steps.map((step) => ({
        title: step.querySelector("h3")?.textContent.trim() || "",
        copy: step.querySelector("p")?.textContent.trim() || "",
        artifact: step.dataset.stepArtifact || ""
      }));

      if (stepData.every((step) => step.title && step.copy && step.artifact)) {
        const buttons = stepData.map((step, index) => {
          const button = document.createElement("button");
          button.type = "button";
          button.className = "workflow-step";
          button.dataset.workflowStep = String(index);
          button.setAttribute("aria-controls", detail.id);
          button.setAttribute("aria-pressed", "false");

          const number = document.createElement("span");
          number.className = "workflow-step-number";
          number.textContent = String(index + 1).padStart(2, "0");

          const label = document.createElement("span");
          label.textContent = step.title;
          button.append(number, label);
          controls.append(button);
          return button;
        });

        let activeStep = 0;
        const renderStep = (index) => {
          activeStep = Math.max(0, Math.min(index, stepData.length - 1));
          buttons.forEach((button, buttonIndex) => {
            button.setAttribute("aria-pressed", String(buttonIndex === activeStep));
          });
          title.textContent = stepData[activeStep].title;
          copy.textContent = stepData[activeStep].copy;
          artifact.textContent = stepData[activeStep].artifact;
          moveButtons.forEach((button) => {
            const direction = Number(button.dataset.workflowMove);
            button.disabled = activeStep + direction < 0 || activeStep + direction >= stepData.length;
          });
        };

        controls.addEventListener("click", (event) => {
          if (!(event.target instanceof Element)) {
            return;
          }
          const button = event.target.closest("button[data-workflow-step]");
          const index = buttons.indexOf(button);
          if (index >= 0) {
            renderStep(index);
          }
        });

        controls.addEventListener("keydown", (event) => {
          const currentButton = event.target instanceof Element
            ? event.target.closest("button[data-workflow-step]")
            : null;
          const index = buttons.indexOf(currentButton);
          if (index < 0) {
            return;
          }

          let nextIndex = index;
          if (event.key === "ArrowRight" || event.key === "ArrowDown") {
            nextIndex = Math.min(index + 1, buttons.length - 1);
          } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
            nextIndex = Math.max(index - 1, 0);
          } else if (event.key === "Home") {
            nextIndex = 0;
          } else if (event.key === "End") {
            nextIndex = buttons.length - 1;
          } else {
            return;
          }

          event.preventDefault();
          renderStep(nextIndex);
          buttons[nextIndex].focus();
        });

        workflowInteractive.addEventListener("click", (event) => {
          if (!(event.target instanceof Element)) {
            return;
          }
          const button = event.target.closest("[data-workflow-move]");
          if (!button || button.disabled) {
            return;
          }
          renderStep(activeStep + Number(button.dataset.workflowMove));
          buttons[activeStep].focus();
        });

        renderStep(0);
        workflowFallback.hidden = true;
        workflowInteractive.hidden = false;
      }
    }
  }

  const roleControls = document.querySelector("[data-role-controls]");
  const roleSummary = document.querySelector("[data-role-summary]");
  const rolePanels = document.querySelector("[data-role-panels]");

  if (roleControls && roleSummary && rolePanels) {
    const panels = Array.from(rolePanels.querySelectorAll("li[data-role-key]"));
    const roles = panels.map((panel) => ({
      key: panel.dataset.roleKey,
      label: panel.querySelector("h3")?.textContent.trim() || "",
      panel
    })).filter((role) => role.key && role.label);

    if (roles.length > 1) {
      const buttons = roles.map((role) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "role-choice";
        button.dataset.roleKey = role.key;
        button.setAttribute("aria-pressed", "false");
        button.textContent = role.label;
        roleControls.append(button);
        return button;
      });

      const selectRole = (activeIndex) => {
        roles.forEach((role, index) => {
          const isActive = index === activeIndex;
          buttons[index].setAttribute("aria-pressed", String(isActive));
          role.panel.hidden = !isActive;
        });
        roleSummary.textContent = `${roles[activeIndex].label} dipilih. Contoh menjelaskan aktivitas untuk perspektif ini.`;
      };

      roleControls.hidden = false;
      roleControls.addEventListener("click", (event) => {
        if (!(event.target instanceof Element)) {
          return;
        }
        const button = event.target.closest("button[data-role-key]");
        const index = buttons.indexOf(button);
        if (index >= 0) {
          selectRole(index);
        }
      });
      selectRole(0);
    }
  }
})();
