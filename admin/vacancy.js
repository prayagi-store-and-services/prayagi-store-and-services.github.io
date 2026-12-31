/* /admin/ → tab "भर्ती / नौकरी". मालिक सारी पोस्ट देख/बदल/रोक/हटा सकता है. */
import { initVacancyPanel } from '../assets/vacancy-form.js';

initVacancyPanel({ root: document.getElementById('vacancy-root'), mode: 'owner' });
