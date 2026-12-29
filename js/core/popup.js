function open(message, buttons) {
  const popup = document.createElement("dialog");
  popup.className = "popup";
  popup.setAttribute("role", "alertdialog");
  popup.innerHTML = `<form method="dialog"><p></p><div class="actions"></div></form>`;
  popup.querySelector("p").textContent = message;
  popup.querySelector(".actions").append(...buttons.map(([text, value, className], i) =>
    Object.assign(document.createElement("button"), { textContent: text, value, className: className || "", autofocus: i === 0 })));
  document.body.append(popup);
  popup.showModal();
  return new Promise(resolve => popup.onclose = () => {
    popup.remove();
    resolve(popup.returnValue);
  });
}

export const notify = message => open(message, [["Đóng", "ok", "primary"]]);
export const ask = message => open(message, [["Hủy", "cancel"], ["Đồng ý", "ok", "primary"]]).then(value => value === "ok");
export const choose = (message, choices) => open(message, [["Hủy", "cancel"], ...choices.map(([text, value]) => [text, value, "primary"])]);

let warned = false;
document.addEventListener("invalid", async e => {
  e.preventDefault();
  if (warned) return;
  warned = true;
  const field = e.target;
  const name = field.labels?.[0]?.firstChild.textContent.trim() || field.getAttribute("aria-label") || "thông tin";
  await notify(field.value.trim() ? `Ô "${name}" chưa hợp lệ.` : `Vui lòng điền ô "${name}".`);
  warned = false;
  field.focus();
}, true);
