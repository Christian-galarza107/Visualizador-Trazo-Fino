import '@fontsource/cormorant-garamond/500.css';
import '@fontsource/cormorant-garamond/500-italic.css';
import '@fontsource/barlow/400.css';
import '@fontsource/barlow/500.css';
import '@fontsource/barlow/600.css';
import './styles.css';

// Los destinos todavía no existen: cada acción muestra u oculta un aviso de estado
// dentro de su tarjeta, sin navegar a páginas falsas.
function initPrototypeNotices(root: ParentNode = document): void {
  root.querySelectorAll<HTMLButtonElement>('.card__action[aria-controls]').forEach((button) => {
    const notice = document.getElementById(button.getAttribute('aria-controls') ?? '');
    if (!notice) return;
    button.addEventListener('click', () => {
      const open = button.getAttribute('aria-expanded') === 'true';
      button.setAttribute('aria-expanded', String(!open));
      notice.hidden = open;
    });
  });
}

initPrototypeNotices();
