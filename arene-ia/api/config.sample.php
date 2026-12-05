<?php
/**
 * Arène des IA — fichier de configuration (MODÈLE).
 *
 * 1. Copie ce fichier sous le nom  arene-ia-config.php
 * 2. Place-le de préférence EN DEHORS du dossier public de ton hébergement
 *    (ex. : /home/toncompte/arene-ia-config.php, à côté de public_html/www).
 *    À défaut, nomme-le  config.php  dans ce dossier api/ : le .htaccess
 *    en bloque l'accès depuis le web.
 * 3. Remplis tes clés. Une clé vide = IA désactivée (affichée « non configurée »).
 *
 * Ce fichier ne doit JAMAIS être publié sur GitHub (il est dans .gitignore).
 */

return [

    // Mode démo : réponses simulées, aucune clé nécessaire. Passe à false
    // dès que tu as mis au moins une vraie clé.
    'demo_mode' => true,

    // Code d'accès (fortement conseillé) : sans lui, n'importe qui trouvant
    // l'URL pourrait consommer tes quotas. Laisse '' pour désactiver.
    'access_code' => '',

    // Délai max d'attente d'une IA, en secondes.
    'timeout' => 60,

    // ---- Clés API (côté serveur uniquement) ----
    'keys' => [
        'gemini'     => '',   // https://aistudio.google.com  → Get API key   (AIza…)
        'mistral'    => '',   // https://console.mistral.ai   → API Keys
        'openrouter' => '',   // https://openrouter.ai        → Keys          (sk-or-v1-…)
        'anthropic'  => '',   // plus tard : https://console.anthropic.com
        'openai'     => '',   // plus tard : https://platform.openai.com
    ],

    // ---- Les IA de l'arène ----
    // id        : identifiant unique (lettres, chiffres, tirets)
    // name      : nom affiché
    // provider  : gemini | mistral | openrouter | anthropic | openai
    // model     : identifiant du modèle chez le fournisseur
    // color     : couleur de la carte
    // enabled   : true/false
    'models' => [
        [
            'id' => 'gemini', 'name' => 'Gemini 2.5 Flash', 'provider' => 'gemini',
            'model' => 'gemini-2.5-flash', 'color' => '#4f8cff', 'enabled' => true,
        ],
        [
            'id' => 'mistral', 'name' => 'Mistral Small', 'provider' => 'mistral',
            'model' => 'mistral-small-latest', 'color' => '#ff7a1a', 'enabled' => true,
        ],
        // Les modèles gratuits OpenRouter (suffixe :free) changent souvent :
        // vérifie la liste sur https://openrouter.ai/models (filtre « Free »)
        // et remplace l'identifiant si l'appli affiche « modèle introuvable ».
        [
            'id' => 'llama', 'name' => 'Llama 3.3 70B', 'provider' => 'openrouter',
            'model' => 'meta-llama/llama-3.3-70b-instruct:free', 'color' => '#a76bff', 'enabled' => true,
        ],
        [
            'id' => 'deepseek', 'name' => 'DeepSeek', 'provider' => 'openrouter',
            'model' => 'deepseek/deepseek-chat-v3-0324:free', 'color' => '#19c3a6', 'enabled' => true,
        ],

        // ---- Pour plus tard (payant) : mets la clé ci-dessus et passe enabled à true ----
        [
            'id' => 'claude', 'name' => 'Claude', 'provider' => 'anthropic',
            'model' => 'claude-sonnet-5-5', 'color' => '#d97757', 'enabled' => false,
        ],
        [
            'id' => 'chatgpt', 'name' => 'ChatGPT', 'provider' => 'openai',
            'model' => 'gpt-5-mini', 'color' => '#10a37f', 'enabled' => false,
        ],
    ],
];
