document.addEventListener("DOMContentLoaded", function () {
  const burger = document.querySelector(".burger");
  const navLinks = document.querySelector(".nav-links");

  if (burger && navLinks) {
    burger.addEventListener("click", function () {
      const open = navLinks.classList.toggle("open");
      burger.setAttribute("aria-expanded", open);
    });
  }

  // subtle parallax on the floating hero cards
  const stage = document.querySelector(".hero-stage");
  if (stage && window.matchMedia("(pointer: fine)").matches) {
    const cards = stage.querySelectorAll(".float-card");
    stage.addEventListener("mousemove", (e) => {
      const rect = stage.getBoundingClientRect();
      const x = (e.clientX - rect.left) / rect.width - 0.5;
      const y = (e.clientY - rect.top) / rect.height - 0.5;
      cards.forEach((card, i) => {
        const depth = (i + 1) * 6;
        card.style.transform = `translate(${x * depth}px, ${y * depth}px)`;
      });
    });
  }
});
