// apps/components/src/components/ids.js
var e = 0;
function t(t, n) {
	return t.id ||= `${n}-${++e}`, t.id;
}
// apps/components/src/components/keys.js
function n(e, t, n, { prev: r, next: i }) {
	if (n === 0) return null;
	switch (e) {
		case r: return (t - 1 + n) % n;
		case i: return (t + 1) % n;
		case "Home": return 0;
		case "End": return n - 1;
		default: return null;
	}
}
// apps/components/src/components/accordion.js
var r = class extends HTMLElement {
	connectedCallback() {
		if (this.buttons) return;
		this.buttons = [...this.querySelectorAll(":scope > :is(h2, h3, h4, h5, h6) > button")];
		let e = this.buttons.length <= 6;
		for (let n of this.buttons) {
			let r = n.parentElement.nextElementSibling;
			r && (n.type = "button", n.setAttribute("aria-controls", t(r, "rw-acc-panel")), e && (r.setAttribute("role", "region"), r.setAttribute("aria-labelledby", t(n, "rw-acc-btn"))), this.setOpen(n, n.getAttribute("aria-expanded") === "true"), r.addEventListener("beforematch", () => this.toggle(n, !0)));
		}
		this.addEventListener("click", this), this.addEventListener("keydown", this);
	}
	handleEvent(e) {
		let t = e.target.closest("button");
		if (this.buttons.includes(t)) {
			if (e.type === "click") this.toggle(t, t.getAttribute("aria-expanded") !== "true");
			else if (e.type === "keydown") {
				let r = n(e.key, this.buttons.indexOf(t), this.buttons.length, {
					prev: "ArrowUp",
					next: "ArrowDown"
				});
				if (r === null) return;
				e.preventDefault(), this.buttons[r].focus();
			}
		}
	}
	toggle(e, t) {
		if (t && this.hasAttribute("single")) for (let t of this.buttons) t !== e && this.setOpen(t, !1);
		this.setOpen(e, t), this.dispatchEvent(new CustomEvent("rw-toggle", {
			bubbles: !0,
			detail: {
				button: e,
				open: t
			}
		}));
	}
	setOpen(e, t) {
		e.setAttribute("aria-expanded", String(t));
		let n = document.getElementById(e.getAttribute("aria-controls"));
		n && (t ? n.removeAttribute("hidden") : n.setAttribute("hidden", "until-found"));
	}
};
customElements.get("rw-accordion") || customElements.define("rw-accordion", r);
export { r as RwAccordion };
