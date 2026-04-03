<img width="1536" height="1024" alt="Design do logo HACCP Digital" src="https://github.com/user-attachments/assets/f214dd11-67f7-4469-8646-e6beb6408c2f" />

# 🍽️ HACCP Digital

**HACCP Digital** é uma aplicação web moderna (PWA) desenvolvida para digitalizar, automatizar e simplificar os registos obrigatórios de Segurança Alimentar (HACCP) em estabelecimentos de restauração. 

Desenhada com foco na usabilidade e rigor técnico, a plataforma substitui os tradicionais dossiês de papel por um sistema inteligente na nuvem, garantindo total conformidade com as normas da ASAE.

---

## ✨ Funcionalidades Principais

* 🌡️ **Controlo de Temperaturas:** Registo diário de equipamentos de frio (positivos/negativos) e equipamentos de conservação a quente.
* 💧 **Monitorização de Óleos:** Registo de avaliação visual e medição de compostos polares das fritadeiras.
* 📦 **Receção de Mercadorias:** Controlo de entradas, fornecedores, lotes e temperaturas de receção.
* 🧹 **Plano de Higienização:** Gestão de limpezas por áreas (Cozinha, Sala, WCs) com assinatura digital dos funcionários através de PIN de segurança.
* 🛡️ **Serviços e Docs Externos:** Arquivo digital de inspeções (Pragas, Gás, Ambiental, etc.) com **alertas automáticos inteligentes** para certificados a caducar nos próximos 30 dias. Suporte para anexos leves (PDF, ZIP, Foto) e links diretos para a nuvem (Google Drive).
* 📑 **Fichas Técnicas:** Repositório digital para arquivar as fichas de segurança dos produtos e detergentes.
* 📊 **Geração de Relatórios (PDF):** Exportação automática de grelhas mensais de registos, formatadas e prontas para entrega em auditorias.
* 🧠 **Alertas Inteligentes:** O sistema monitoriza a base de dados em tempo real e avisa caso existam dias em falta nos registos obrigatórios.

---

## 🛠️ Stack Tecnológica

* **Frontend:** React 18, TypeScript, Vite
* **Estilização:** Tailwind CSS, Lucide Icons
* **Backend / Base de Dados:** Firebase (Firestore & Authentication)
* **Geração de PDFs:** `jspdf` e `jspdf-autotable`
* **Instalação Mobile/PC:** Vite PWA (Progressive Web App) para funcionamento nativo offline/online.

---

## 🚀 Como Correr o Projeto Localmente

### Pré-requisitos
* [Node.js](https://nodejs.org/) instalado no seu computador.
* Uma conta no [Firebase](https://firebase.google.com/) com um projeto configurado (Firestore e Authentication ativados).

### Instalação

1. Clone o repositório:
   ```bash
   git clone [https://github.com/O-SEU-UTILIZADOR/haccp-digital.git](https://github.com/O-SEU-UTILIZADOR/haccp-digital.git)
Entre na pasta do projeto e instale as dependências:

Bash
cd haccp-digital
npm install
Crie um ficheiro .env na raiz do projeto e configure as suas chaves do Firebase:

Fragmento do código
VITE_FIREBASE_API_KEY="sua_api_key_aqui"
VITE_FIREBASE_AUTH_DOMAIN="seu_auth_domain_aqui"
VITE_FIREBASE_PROJECT_ID="seu_project_id_aqui"
VITE_FIREBASE_STORAGE_BUCKET="seu_storage_bucket_aqui"
VITE_FIREBASE_MESSAGING_SENDER_ID="seu_sender_id_aqui"
VITE_FIREBASE_APP_ID="seu_app_id_aqui"
Inicie o servidor de desenvolvimento:

Bash
npm run dev
Abra o seu navegador em http://localhost:5173.

☁️ Publicação (Deploy)
Este projeto está perfeitamente otimizado para ser publicado no Vercel.
Inclui o ficheiro vercel.json nativo para gestão correta de rotas (evitando erros 404 em recarregamentos de página). Lembre-se apenas de configurar as Environment Variables no painel do Vercel antes de fazer o Deploy.

Desenvolvido para revolucionar a gestão documental no setor da restauração.
<img width="1536" height="1024" alt="Design do logo HACCP Digital" src="https://github.com/user-attachments/assets/f214dd11-67f7-4469-8646-e6beb6408c2f" />
