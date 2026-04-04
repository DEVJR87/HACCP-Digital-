# 🚀 HACCP Digital - Sistema de Gestão Alimentar (SaaS)

<img width="1536" height="1024" alt="icon" src="https://github.com/user-attachments/assets/bb279bd6-db3b-4f82-ad17-143de50749dd" />

O **HACCP Digital** é uma plataforma SaaS (Software as a Service) desenvolvida para revolucionar e simplificar a conformidade com as normas da ASAE no setor da restauração.

> Esqueça os dossiês de papel e as assinaturas esquecidas.

A aplicação permite a restaurantes, cafés e hotéis automatizar todo o seu sistema de HACCP, gerar relatórios em PDF à prova de multas e gerir a sua equipa com assinaturas digitais por PIN.

---

## ✨ Funcionalidades Principais

- 🌡️ **Registos de Temperatura**  
  Controlo diário de equipamentos de frio e calor.

- 💧 **Avaliação de Óleos**  
  Registo de compostos polares e controlo de substituição de óleo.

- 📦 **Receção de Mercadorias**  
  Gestão de lotes, fornecedores e temperaturas na entrega.

- 📋 **Plano de Higienização**  
  Tarefas diárias, semanais e mensais organizadas por área.

- 🔐 **Assinaturas por PIN**  
  Cada funcionário valida os registos com PIN individual.

- 📄 **Exportação PDF (ASAE)**  
  Geração automática de relatórios mensais completos ou por equipamento.

- 🛡️ **Gestão de Documentos Externos**  
  Controlo de certificados (pragas, água, medicina no trabalho) com alertas.

- 🧑‍🍳 **Fichas Técnicas**  
  Gestão de receitas com cálculo de custos e alergénios.

- 📅 **Gestão de Ausências**  
  Registo de dias de encerramento ou férias.

- 📶 **Modo Offline Resiliente**  
  Funciona sem internet (ex: câmaras frigoríficas) com sincronização automática.

- 📱 **UX Mobile Otimizada**  
  Interface rápida, responsiva e adaptada a tablets e smartphones.

---

## 🔒 Segurança e Compliance (Nível Empresarial)

A plataforma foi desenhada para resistir a auditorias rigorosas e garantir integridade total dos dados:

- 🔍 **Cofre de Auditoria (Audit Trail)**  
  Registo inalterável de todas as edições e eliminações.  
  Acesso restrito com re-autenticação do gerente.

- 🔐 **Cofre de PINs Privado**  
  PINs armazenados em subcoleções seguras (`private/auth`), inacessíveis no frontend.

- ⚡ **Otimização de Base de Dados**  
  Ficheiros pesados (PDFs e imagens) armazenados no Firebase Storage para melhor performance.

---

## 👑 Arquitetura SaaS e Paywall

Sistema preparado para comercialização B2B:

- 🏢 **Multi-Tenant**  
  Dados isolados por cliente (`companyId`)

- 🎁 **Trial Automático**  
  7 dias gratuitos no registo

- 🔄 **Auto-Healing**  
  Recuperação automática de dados em caso de falha inicial

- 🧠 **Painel CEO**  
  Gestão global de clientes, licenças e bloqueios

- 🚫 **Paywall Blindado (Anti-Bypass)**  
  Bloqueio ao nível do React DOM (Unmount), impedindo bypass via DevTools

---

## 🛠️ Stack Tecnológica

- **Frontend:** React (Vite) + TypeScript  
- **Estilização:** Tailwind CSS  
- **Ícones:** Lucide React  
- **Backend:** Firebase (Auth + Firestore + Storage)  
- **PDF:** jsPDF + jsPDF-AutoTable  
- **Routing:** React Router DOM  
- **Datas:** date-fns  

---

## ⚙️ Como Executar Localmente

### 1. Clonar o repositório
```bash
git clone https://github.com/seu-usuario/haccp-digital.git

npm install

VITE_FIREBASE_API_KEY=sua_api_key
VITE_FIREBASE_AUTH_DOMAIN=seu_auth_domain
VITE_FIREBASE_PROJECT_ID=seu_project_id
VITE_FIREBASE_STORAGE_BUCKET=seu_storage_bucket
VITE_FIREBASE_MESSAGING_SENDER_ID=seu_messaging_sender_id
VITE_FIREBASE_APP_ID=seu_app_id
npm run dev
📝 Regras de Segurança do Firestore
Isolamento total entre clientes
Acesso restrito por companyId
Rota especial para administração (isAdmin)
Proteção contra acesso indevido entre restaurantes

👨‍💻 Autor

Desenvolvido com dedicação por JuniorDev
© Todos os direitos reservados
