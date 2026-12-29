// The comparison and native checklists remain readable without JavaScript.
function openChecklist(hash) {
  const checklist = document.getElementById(hash.slice(1));
  if (checklist?.matches('.pg-checklists details')) checklist.open = true;
}
// Expand before the browser follows the anchor, even when the hash is unchanged.
for (const link of document.querySelectorAll('.pg-directory a')) {
  link.addEventListener('click', () => openChecklist(link.hash));
}
openChecklist(location.hash);
window.addEventListener('hashchange', () => openChecklist(location.hash));

const filters = document.querySelector('.pg-filters');
const rows = document.querySelectorAll('.pg-directory article');
const count = document.querySelector('#pg-count');
const tips = document.querySelectorAll('.pg-directory p[data-bba]');
for (const tip of tips) tip.dataset.original = tip.textContent;
if (document.querySelector('.lead-dialog')) {
  document.querySelector('.pg-form button[type="submit"]').disabled = false;
}
filters.hidden = false;
filters.addEventListener('click', event => {
  const selected = event.target.closest('button[data-subject]');
  if (!selected) return;
  const subject = selected.dataset.subject;
  for (const tip of tips) tip.textContent = tip.dataset[subject] || tip.dataset.original;
  for (const button of filters.querySelectorAll('button')) {
    button.setAttribute('aria-pressed', String(button === selected));
  }
  let visible = 0;
  for (const row of rows) {
    for (const course of row.querySelectorAll('[data-track]')) {
      course.hidden = subject !== 'all' && subject !== course.dataset.track;
    }
    row.hidden = !row.querySelector('[data-track]:not([hidden])');
    if (!row.hidden) visible++;
  }
  count.textContent = selected.textContent + ', ' + visible + ' of ' + rows.length + ' colleges shown.';
});
