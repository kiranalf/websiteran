document.getElementById("year").textContent = new Date().getFullYear();

const menuBtn = document.querySelector(".menu-btn");
const nav = document.getElementById("nav");

menuBtn.addEventListener("click", () => {
  const open = nav.classList.toggle("open");
  menuBtn.setAttribute("aria-expanded", open);
});

nav.addEventListener("click", (e) => {
  if (e.target.tagName === "A") {
    nav.classList.remove("open");
    menuBtn.setAttribute("aria-expanded", false);
  }
});

// Form demo: belum terhubung ke server.
document.getElementById("form").addEventListener("submit", (e) => {
  e.preventDefault();
  document.getElementById("status").textContent = "Terima kasih! Pesanmu sudah diterima.";
  e.target.reset();
});
