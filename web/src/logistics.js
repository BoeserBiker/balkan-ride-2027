const STORAGE_KEY = 'balkan-ride-2027-logistics';

function readChecklistState() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    const parsed = saved ? JSON.parse(saved) : {};
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch (error) {
    console.error('Gespeicherte Logistik-Häkchen konnten nicht gelesen werden.', error);
    return {};
  }
}

export function renderLogisticsChecklist({ container, markdown, marked, DOMPurify }) {
  container.innerHTML = DOMPurify.sanitize(marked.parse(markdown));
  container.querySelector(':scope > h1')?.remove();
  const document = container.ownerDocument;
  const navigation = document.querySelector('#logistics-navigation');
  const progress = document.querySelector('#logistics-progress');
  navigation.replaceChildren();
  const headings = [...container.querySelectorAll(':scope > h2')];
  const shortTopics = [
    [/Papiere & Dokumente/i, 'Papiere'],
    [/Technische Routen-Realität & Navigation/i, 'Navigation'],
    [/Infrastruktur vor Ort/i, 'Sprit & Pannen'],
    [/Recruiting & Gruppenpsychologie/i, 'Mitfahrer'],
    [/Final-Plan V7: Buchungen/i, 'Buchungen'],
    [/V7-Routenwerte/i, 'Routenwerte'],
  ];
  headings.forEach((heading, index) => {
    const section = document.createElement('section');
    section.className = 'logistics-card';
    heading.id = `logistics-topic-${index + 1}`;
    heading.tabIndex = -1;
    section.setAttribute('aria-labelledby', heading.id);
    heading.before(section);
    section.append(heading);
    while (section.nextElementSibling && section.nextElementSibling.tagName !== 'H2') {
      section.append(section.nextElementSibling);
    }
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = shortTopics.find(([pattern]) => pattern.test(heading.textContent))?.[1]
      ?? heading.textContent.replace(/^\d+\.\s*/, '').trim();
    button.addEventListener('click', () => {
      heading.scrollIntoView({ block: 'start', behavior: 'smooth' });
      heading.focus({ preventScroll: true });
    });
    navigation.append(button);
  });
  const state = readChecklistState();
  const checkboxes = [...container.querySelectorAll('input[type="checkbox"]')];

  const updateProgress = () => {
    progress.textContent = `${checkboxes.filter((checkbox) => checkbox.checked).length} von ${checkboxes.length} Punkten erledigt`;
  };
  checkboxes.forEach((checkbox, index) => {
    checkbox.disabled = false;
    checkbox.checked = Boolean(state[index]);
    const item = checkbox.closest('li');
    const label = document.createElement('label');
    const content = document.createElement('span');
    content.className = 'logistics-item-content';
    checkbox.remove();
    while (item.firstChild) content.append(item.firstChild);
    label.append(checkbox, content);
    item.append(label);
    item.classList.add('logistics-check-item');
    checkbox.addEventListener('change', () => {
      state[index] = checkbox.checked;
      updateProgress();
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      } catch (error) {
        console.error('Logistik-Häkchen konnten nicht gespeichert werden.', error);
      }
    });
  });
  updateProgress();
}
