/* /staff/ → tab "भर्ती पोस्ट करें". असली काम assets/vacancy-form.js में है. */
import { initVacancyPanel } from '../assets/vacancy-form.js';

initVacancyPanel({ root: document.getElementById('vacancy-root'), mode: 'staff' });
