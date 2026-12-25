// The icons of the things that are still tied on the roof.
import mattressIcon from 'lucide-static/icons/bed-single.svg?raw';
import lampIcon from 'lucide-static/icons/lamp-floor.svg?raw';
import plantIcon from 'lucide-static/icons/plant-pot.svg?raw';

// Drawn like the icons of the package, which has no table, chair or rug.
const drawn = (paths) => `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${paths}</svg>`;
const icons = {
  lamp: lampIcon,
  rug: drawn('<circle cx="6.5" cy="12" r="4.5"/><path d="M6.5 12h.01"/><path d="M6.5 7.5h13A1.5 1.5 0 0 1 21 9v6a1.5 1.5 0 0 1-1.5 1.5h-13"/><path d="M14 7.5v9"/><path d="M17.5 7.5v9"/>'),
  chair: drawn('<path d="M7 3v18"/><path d="M7 13h10v8"/><path d="M7 6h3"/>'),
  table: drawn('<path d="M3 8h18"/><path d="M6 8v11"/><path d="M18 8v11"/>'),
  mattress: mattressIcon,
  plant: plantIcon,
};

export function createLoadLine(box) {
  let shown = '';
  return {
    // `left` are the things in the order they fall, or nothing without a load.
    update(left) {
      const state = left ? left.join() || 'plant' : '';
      if (state === shown) return;
      const lost = left && shown ? [...box.children].filter(({ dataset }) => dataset.thing !== 'plant' && !left.includes(dataset.thing)) : [];
      const grows = !shown || !left || left.length >= box.querySelectorAll('i:not(.lost)').length;
      shown = state;
      box.hidden = !left;
      if (!left) return;
      if (grows) {
        box.replaceChildren(...[...left, 'plant'].map((name) => {
          const item = Object.assign(document.createElement('i'), { innerHTML: icons[name] });
          item.dataset.thing = name;
          return item;
        }));
      } else {
        for (const item of lost.filter((one) => !one.classList.contains('lost'))) {
          item.classList.add('lost');
          Promise.all(item.getAnimations().map(({ finished }) => finished)).then(() => item.remove(), () => {});
        }
      }
    },
  };
}
