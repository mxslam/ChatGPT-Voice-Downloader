/**
 * ChatGPT Voice Reader - Popup Script
 * Gère la sélection des voix ChatGPT natives
 */

// Variables globales
let voices = [];
let selectedVoice = null;

// Éléments DOM
let voiceSelect, voiceInfo, voiceName, voiceLang, testButton, testText, statusIndicator, statusText;

/**
 * Initialise le popup
 */
function init() {
  try {
    // Récupérer les éléments DOM
    voiceSelect = document.getElementById('voice-select');
    voiceInfo = document.getElementById('voice-info');
    voiceName = document.getElementById('voice-name');
    voiceLang = document.getElementById('voice-lang');
    testButton = document.getElementById('test-voice');
    testText = document.getElementById('test-text');
    statusIndicator = document.getElementById('status-indicator');
    statusText = document.querySelector('.status-text');

    if (!voiceSelect || !testButton || !testText || !statusIndicator) {
      console.error('Éléments DOM manquants');
      return;
    }

    // Configurer les événements
    setupEventListeners();

    // Charger les voix ChatGPT
    loadVoices();

    console.log('Popup ChatGPT Voice Reader initialisé');
  } catch (error) {
    console.error("Erreur lors de l'initialisation du popup:", error);
  }
}

/**
 * Configure les écouteurs d'événements
 */
function setupEventListeners() {
  try {
    // Sélection de voix
    voiceSelect.addEventListener('change', (e) => {
      const voiceName = e.target.value;
      if (voiceName) {
        const voice = voices.find((v) => v.name === voiceName);
        if (voice) {
          selectVoice(voice);
        }
      }
    });

    // Test de voix
    testButton.addEventListener('click', testSelectedVoice);

    console.log('Événements configurés');
  } catch (error) {
    console.error('Erreur lors de la configuration des événements:', error);
  }
}

/**
 * Charge les voix ChatGPT natives
 */
function loadVoices() {
  try {
    updateStatus('Chargement des voix ChatGPT...', 'loading');

    // Voix ChatGPT natives disponibles
    voices = [
      { name: 'ember', lang: 'en-US', displayName: 'Ember' },
      { name: 'maple', lang: 'en-US', displayName: 'Maple' },
      { name: 'juniper', lang: 'en-US', displayName: 'Juniper' },
      { name: 'breeze', lang: 'en-US', displayName: 'Breeze' },
      { name: 'cove', lang: 'en-US', displayName: 'Cove' },
      { name: 'spruce', lang: 'en-US', displayName: 'Spruce' },
      { name: 'sol', lang: 'en-US', displayName: 'Sol' },
      { name: 'arbor', lang: 'en-US', displayName: 'Arbor' },
    ];

    populateVoiceSelect();
    loadSelectedVoice();
    updateStatus('Voix ChatGPT chargées', 'success');
  } catch (error) {
    console.error('Erreur lors du chargement des voix:', error);
    updateStatus('Erreur lors du chargement des voix', 'error');
  }
}

/**
 * Remplit le sélecteur de voix
 */
function populateVoiceSelect() {
  try {
    voiceSelect.innerHTML = '';

    voices.forEach((voice) => {
      const option = document.createElement('option');
      option.value = voice.name;
      option.textContent = voice.displayName;
      voiceSelect.appendChild(option);
    });

    console.log('Sélecteur de voix rempli');
  } catch (error) {
    console.error('Erreur lors du remplissage du sélecteur:', error);
  }
}

/**
 * Charge la voix sélectionnée depuis localStorage
 */
function loadSelectedVoice() {
  try {
    const savedVoice = localStorage.getItem('chatgpt-voice-reader-voice');
    if (savedVoice) {
      const voiceData = JSON.parse(savedVoice);
      const voice = voices.find((v) => v.name === voiceData.name);
      if (voice) {
        voiceSelect.value = voice.name;
        selectVoice(voice);
      }
    } else {
      // Sélectionner Ember par défaut
      const defaultVoice = voices.find((v) => v.name === 'ember');
      if (defaultVoice) {
        voiceSelect.value = defaultVoice.name;
        selectVoice(defaultVoice);
      }
    }
  } catch (error) {
    console.error('Erreur lors du chargement de la voix sélectionnée:', error);
  }
}

/**
 * Sélectionne une voix
 */
function selectVoice(voice) {
  try {
    selectedVoice = voice;
    localStorage.setItem('chatgpt-voice-reader-voice', JSON.stringify(voice));
    chrome.storage?.local?.set({ voice: voice.name });
    updateVoiceInfo(voice);
    notifyContentScript(voice);
    console.log('Voix ChatGPT sélectionnée:', voice.name);
  } catch (error) {
    console.error('Erreur lors de la sélection de la voix:', error);
  }
}

/**
 * Met à jour les informations de voix affichées
 */
function updateVoiceInfo(voice) {
  try {
    voiceName.textContent = voice.displayName;
    voiceLang.textContent = `(${voice.name})`;
    voiceInfo.style.display = 'block';
  } catch (error) {
    console.error('Erreur lors de la mise à jour des informations de voix:', error);
  }
}

/**
 * Teste la voix sélectionnée
 */
async function testSelectedVoice() {
  const text = testText.value.trim();
  if (!text) {
    alert('Veuillez entrer du texte pour tester la voix.');
    return;
  }

  if (!selectedVoice) {
    alert('Veuillez sélectionner une voix.');
    return;
  }

  try {
    updateStatus('Test avec la voix ChatGPT...', 'loading');
    testButton.disabled = true;

    await testChatGPTVoice(text);

    updateStatus('Test terminé avec succès', 'success');
  } catch (error) {
    console.error('Erreur lors du test de voix:', error);
    updateStatus('Erreur lors du test', 'error');
    alert('Erreur lors du test: ' + error.message);
  } finally {
    testButton.disabled = false;
  }
}

/**
 * Teste la voix ChatGPT
 */
async function testChatGPTVoice(text) {
  try {
    // Générer un ID de message unique
    const messageId = generateMessageId();

    // Construire l'URL de synthèse vocale ChatGPT
    const synthesizeUrl = `https://chatgpt.com/backend-api/synthesize?message_id=${messageId}&conversation_id=test&voice=${selectedVoice.name}`;

    console.log('Test de synthèse vocale ChatGPT:', synthesizeUrl);

    // Faire la requête à l'API ChatGPT
    const response = await fetch(synthesizeUrl, {
      method: 'GET',
      headers: {
        Accept: 'audio/aac, audio/*, */*',
        Referer: 'https://chatgpt.com',
        'User-Agent': navigator.userAgent,
        Authorization: getAuthToken(),
      },
    });

    if (!response.ok) {
      throw new Error(`Erreur API ChatGPT: ${response.status} ${response.statusText}`);
    }

    // Récupérer l'audio
    const audioBlob = await response.blob();

    if (audioBlob.size === 0) {
      throw new Error('Audio vide reçu de ChatGPT');
    }

    // Créer un élément audio et le jouer
    const audioUrl = URL.createObjectURL(audioBlob);
    const audio = new Audio(audioUrl);

    return new Promise((resolve, reject) => {
      audio.onloadeddata = () => {
        console.log('Audio ChatGPT chargé pour le test');
      };

      audio.onended = () => {
        console.log('Test audio terminé');
        URL.revokeObjectURL(audioUrl);
        resolve();
      };

      audio.onerror = (error) => {
        console.error('Erreur lors du test audio:', error);
        URL.revokeObjectURL(audioUrl);
        reject(error);
      };

      audio.play().catch(reject);
    });
  } catch (error) {
    console.error('Erreur lors du test ChatGPT:', error);
    throw error;
  }
}

/**
 * Génère un ID de message unique
 */
function generateMessageId() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/**
 * Récupère le token d'authentification
 */
function getAuthToken() {
  // Essayer de récupérer le token depuis les cookies
  const cookies = document.cookie.split(';');
  for (let cookie of cookies) {
    const [name, value] = cookie.trim().split('=');
    if (name === 'access_token' || name === 'auth_token') {
      return `Bearer ${value}`;
    }
  }

  // Fallback: utiliser un token générique
  return 'Bearer ' + (localStorage.getItem('chatgpt-token') || 'temp-token');
}

/**
 * Notifie le content script du changement de voix
 */
function notifyContentScript(voice) {
  try {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs[0]) {
        chrome.tabs
          .sendMessage(tabs[0].id, {
            action: 'voiceUpdated',
            voice: voice.name,
          })
          .catch(() => {
            // Ignorer les erreurs si le content script n'est pas chargé
          });
      }
    });
  } catch (error) {
    console.error('Erreur lors de la notification du content script:', error);
  }
}

/**
 * Met à jour le statut
 */
function updateStatus(message, type) {
  try {
    statusText.textContent = message;
    statusIndicator.className = `status-indicator ${type}`;
  } catch (error) {
    console.error('Erreur lors de la mise à jour du statut:', error);
  }
}

// Initialiser le popup quand le DOM est prêt
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
