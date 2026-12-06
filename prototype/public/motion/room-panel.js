"use strict";

// 同一入口供静态原型和联机房间使用。直接双击原型时，链接在独立页面打开，
// 让浏览器按顶层页面的规则申请摄像头权限。
customElements.define("kanshan-motion", class extends HTMLElement {
  connectedCallback() {
    this.addEventListener("click", this.openPanel);
  }

  disconnectedCallback() {
    this.removeEventListener("click", this.openPanel);
    this.closePanel();
  }

  openPanel = event => {
    const link = event.target.closest("a[href]");
    if (!link || event.defaultPrevented || event.button !== 0 ||
        event.ctrlKey || event.metaKey || event.shiftKey || event.altKey ||
        location.protocol === "file:" || link.origin !== location.origin) return;
    event.preventDefault();
    if (this.panel) return;

    const panel = document.createElement("dialog");
    panel.className = "motion-room-panel";
    panel.setAttribute("aria-label", "私人动作识别");
    const bar = document.createElement("div");
    bar.className = "motion-room-bar";
    const heading = document.createElement("strong");
    heading.textContent = "私人动作识别";
    const back = document.createElement("button");
    back.type = "button";
    back.textContent = "返回自习室";
    back.onclick = () => this.closePanel();
    bar.append(heading, back);
    const frame = document.createElement("iframe");
    frame.title = "动作识别台";
    frame.allow = "camera 'self'";
    frame.src = link.href;
    panel.append(bar, frame);
    panel.addEventListener("cancel", event => {
      event.preventDefault();
      this.closePanel();
    });
    // 保留识别台自身说明弹窗的 Escape 行为。
    frame.addEventListener("load", () => {
      frame.contentDocument?.addEventListener("keydown", event => {
        if (event.key === "Escape" && !frame.contentDocument.querySelector("dialog[open]")) {
          event.preventDefault();
          this.closePanel();
        }
      });
    });
    this.panel = panel;
    this.trigger = link;
    document.body.append(panel);
    panel.showModal();
    window.dispatchEvent(new CustomEvent("kanshan-motion-panel", { detail: { open: true } }));
  };

  closePanel() {
    if (!this.panel) return;
    const panel = this.panel;
    this.panel = null;
    const frame = panel.querySelector("iframe");
    frame.contentDocument?.dispatchEvent(new Event("kanshan-motion-stop"));
    panel.close();
    panel.remove();
    if (this.trigger.isConnected) this.trigger.focus();
    this.trigger = null;
    window.dispatchEvent(new CustomEvent("kanshan-motion-panel", { detail: { open: false } }));
  }
});
