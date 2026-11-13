export function initMobileNav() {
  const menuBtn = document.getElementById('menuBtn');
  const nav = document.getElementById('nav');
  const mainEl = document.querySelector('main');
  const footEl = document.querySelector('footer');
  if (!menuBtn || !nav || !mainEl || !footEl) return;

  function setOpen(open) {
    nav.classList.toggle('open', open);
    menuBtn.setAttribute('aria-expanded', String(open));
    menuBtn.textContent = open ? 'Close' : 'Menu';
    mainEl.inert = open;
    footEl.inert = open;
    document.body.style.overflow = open ? 'hidden' : '';
    if (!open && document.activeElement && nav.contains(document.activeElement)) {
      menuBtn.focus();
    }
  }

  menuBtn.addEventListener('click', () => setOpen(!nav.classList.contains('open')));
  nav.addEventListener('click', (e) => {
    if (e.target.closest('a, button')) setOpen(false);
  });
  window.addEventListener('resize', () => {
    if (window.innerWidth > 1060 && nav.classList.contains('open')) setOpen(false);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && nav.classList.contains('open')) setOpen(false);
  });
}

export function initActiveNavIndicator() {
  const links = [...document.querySelectorAll('.nav__links a')];
  const map = new Map();
  for (const link of links) {
    const id = link.getAttribute('href')?.slice(1);
    if (id) map.set(id, link);
  }
  if (!('IntersectionObserver' in window)) return;

  const observer = new IntersectionObserver(
    (entries) => {
      if (window.scrollY < 160) {
        links.forEach((a) => a.removeAttribute('aria-current'));
        return;
      }
      for (const entry of entries) {
        const link = map.get(entry.target.id);
        if (entry.isIntersecting && link) {
          links.forEach((a) => a.removeAttribute('aria-current'));
          link.setAttribute('aria-current', 'location');
        }
      }
    },
    { rootMargin: '-35% 0px -55% 0px' },
  );

  window.addEventListener('scroll', () => {
    if (window.scrollY < 160) {
      links.forEach((a) => a.removeAttribute('aria-current'));
    }
  }, { passive: true });

  for (const id of map.keys()) {
    const section = document.getElementById(id);
    if (section) observer.observe(section);
  }
}
