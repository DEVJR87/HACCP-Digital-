🚀 HACCP Digital - Sistema de Gestão Alimentar (SaaS)
<img width="1536" height="1024" alt="icon" src="https://github.com/user-attachments/assets/bb279bd6-db3b-4f82-ad17-143de50749dd" />

O HACCP Digital é uma plataforma SaaS (Software as a Service) desenvolvida para revolucionar e simplificar a conformidade com as normas da ASAE no setor da restauração. Esqueça os dossiês de papel e as assinaturas esquecidas.
Esta aplicação permite a restaurantes, cafés e hotéis automatizar todo o seu sistema de HACCP, gerar relatórios em PDF à prova de multas e gerir a sua equipa com assinaturas por PIN digital.
✨ Funcionalidades Principais
🌡️ Registos de Temperatura: Controlo diário de equipamentos de frio e calor.
💧 Avaliação de Óleos: Registo de compostos polares e mudanças de óleo das fritadeiras.
📦 Receção de Mercadorias: Controlo de lotes, fornecedores e temperaturas na entrega.
📋 Plano de Higienização: Tarefas diárias, semanais e mensais por área de serviço.
🔐 Assinaturas por PIN: Cada funcionário assina os registos com um PIN de 4 dígitos seguro.
📄 Exportação PDF (ASAE): Geração automática de relatórios mensais combinados ou por equipamento individual.
🛡️ Gestão de Documentos Externos: Controlo de validades de certificados de pragas, água e medicina no trabalho com alertas de expiração.
🧑‍🍳 Fichas Técnicas: Criação e gestão de fichas técnicas de preparação com cálculo de custos e alergénios.
📅 Gestão de Ausências: Registo fácil de dias de encerramento ou férias para preenchimento automático do histórico.
📶 Modo Offline Resiliente: Continuidade de trabalho em zonas sem Wi-Fi (ex: câmaras de congelação) com sincronização automática na nuvem (persistentLocalCache).
📱 UX Mobile Otimizada: Teclados numéricos automáticos (Numpad) e interface fluida e responsiva para tablets e smartphones de cozinha.
🔒 Segurança e Compliance (Nível Empresarial)
A plataforma foi desenhada para resistir a auditorias rigorosas e tentativas de adulteração:
Cofre de Auditoria (Audit Trail): Registo inalterável e invisível de todas as edições e eliminações de dados. Essencial para provar a integridade dos dados à ASAE. Acesso protegido por dupla verificação (re-autenticação do gerente).
Cofre de PINs Privado: PINs dos funcionários armazenados em subcoleções isoladas (private/auth), inacessíveis no lado do cliente, prevenindo fugas de dados.
Otimização de Base de Dados: Ficheiros pesados (PDFs, Imagens) isolados no Firebase Storage, protegendo a quota de leituras do Firestore e garantindo máxima velocidade.
👑 Arquitetura SaaS e Paywall
A plataforma foi escalada para um modelo de negócio B2B, incluindo:
Sistema Multi-Tenant: Base de dados Firestore isolada por cliente (companyId), garantindo privacidade total.
Trial Automático: 7 dias de teste gratuito atribuídos automaticamente no momento do registo.
Auto-Healing: Recuperação automática de dados de teste em caso de falha de conexão no primeiro login.
Painel de Comando (CEO): Área restrita de administração para gestão global de clientes, renovação de licenças e bloqueios de falta de pagamento.
Paywall Blindado (Anti-Bypass): Bloqueio de subscrições expiradas ao nível do React DOM (Unmount), tornando impossível contornar a barreira de pagamento através do "Inspecionar Elemento" (DevTools).
🛠️ Stack Tecnológica
O projeto foi construído com foco em performance, segurança e uma UI/UX premium:
Frontend: React (Vite) + TypeScript
Estilização: Tailwind CSS
Ícones: Lucide React
Backend & Base de Dados: Firebase Authentication + Cloud Firestore + Firebase Storage
Geração de Documentos: jspdf e jspdf-autotable
Routing: React Router DOM
Tratamento de Datas: date-fns
⚙️ Como executar o projeto localmente
Clone este repositório:
code
Bash
git clone https://github.com/seu-usuario/haccp-digital.git
Instale as dependências:
code
Bash
npm install
Crie um ficheiro .env na raiz do projeto com as suas credenciais do Firebase:
code
Env
VITE_FIREBASE_API_KEY=sua_api_key
VITE_FIREBASE_AUTH_DOMAIN=seu_auth_domain
VITE_FIREBASE_PROJECT_ID=seu_project_id
VITE_FIREBASE_STORAGE_BUCKET=seu_storage_bucket
VITE_FIREBASE_MESSAGING_SENDER_ID=seu_messaging_sender_id
VITE_FIREBASE_APP_ID=seu_app_id
Inicie o servidor de desenvolvimento:
code
Bash
npm run dev
📝 Regras de Segurança do Firestore
A aplicação utiliza regras restritas para garantir que nenhum restaurante acede aos dados de outro, possuindo ainda uma rota de exceção (isAdmin) para o painel de Administração SaaS.

Desenvolvido com dedicação por JuniorDev © Todos os direitos reservados.
