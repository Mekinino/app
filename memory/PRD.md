# PRD — Parque Aquático Ribeiro dos Oliveiras

## Problem Statement
Site 2-em-1 para o Parque Aquático Ribeiro dos Oliveiras: venda de pulseiras (Day Use) e reserva de diárias na hospedagem, com sistema de usuários (admin/funcionário/cliente), calendário de funcionamento controlado pela equipe, pagamentos e painel personalizável.

## Architecture
- Backend: FastAPI + MongoDB (motor). Single `server.py`. All routes under `/api`.
- Frontend: React 19 + Tailwind + shadcn, react-router, framer-motion, sonner.
- Auth: JWT (e-mail/senha, cookie httpOnly `access_token`) + Emergent Google OAuth (cookie `session_token`). Roles: admin, employee, customer.
- Payments: Stripe claimable sandbox (test), BRL, DIY tax mode. Dynamic price_data checkout for wristbands & lodging.

## Personas
- Cliente: compra pulseiras, reserva chalés, vê ingressos com QR.
- Funcionário: marca dias de funcionamento, valida ingressos, vê vendas/reservas.
- Administrador (mekinino@gmail.com): tudo acima + hospedagem CRUD, clientes/cargos, configurações, relatório.

## Core Requirements (static)
- Pulseiras: R$40 dia útil, R$50 fim de semana/feriado, R$30 infantil.
- Calendário de funcionamento (equipe abre/fecha dias; feriado = preço fim de semana).
- Hospedagem: galeria + calendário de check-in/check-out, disponibilidade por unidades.
- Painel administrativo personalizável (preços, textos, contato, imagem hero).
- Pagamento Stripe + QR code de ingresso + validação na entrada.

## Implemented (2026-06)
- Full auth (JWT + Google), roles, admin seed.
- Day Use: calendário, calculadora de pulseiras, checkout Stripe.
- Hospedagem: cards, galeria, modal de reserva com disponibilidade, checkout Stripe.
- Painel admin: Relatório, Funcionamento, Vendas, Reservas, Validar Ingresso, Hospedagem CRUD, Clientes/cargos, Configurações.
- Conta do cliente: pulseiras (QR), reservas.
- **Cupons de desconto**: CRUD no admin (percentual/fixo, por tipo, datas, limite de usos), aplicação no Day Use e Hospedagem, incremento de uso ao pagar.
- **Scanner de QR**: leitura por câmera na aba Validar Ingresso (html5-qrcode) + validação manual.
- **Galeria de fotos**: CRUD no admin (com prévia da imagem ao colar a URL), exibida na home.
- **E-mail de confirmação (Resend gerenciado)**: enviado automaticamente ao confirmar o pagamento — pulseira com QR e detalhes; hospedagem com detalhes da reserva.
- **Conteúdo 100% editável no admin**: marca, preços, terminologia (renomear "Chalé"), contato, todos os textos das seções, atrações (lista) e selos de confiança (lista); páginas renderizam a partir das configurações.
- Testado end-to-end: 100% backend (47/47) + frontend.

## 2026-12-10 — Revisão geral + correção de pagamento
- Conta Stripe de teste expirada (não ativada em 60 dias) → nova conta de teste criada; checkout voltou a funcionar.
- Reservas pendentes não pagas liberam a unidade após 31 min; sessão Stripe expira em 31 min.
- Pagamento só confirmado com payment_status=paid; confirmação idempotente (1 e-mail, 1 uso de cupom).
- Cupom recalculado quando o pedido muda; preço de feriado preservado ao trocar de mês.
- Pedido com total R$0 confirmado sem Stripe; total < R$0,50 recusado.
- Datas passadas bloqueadas; trava contra reserva dupla da última unidade (por processo).
- Login: bloqueio após 5 tentativas/15 min; cookies SameSite=Lax; settings/validar ingresso exigem JSON.
- Erro da Stripe vira mensagem amigável (502).

## Backlog / Next
- P1 (achados da revisão, em aberto): validar ingresso conferindo a data da compra e de forma atômica; checar capacidade de hóspedes no checkout; reservar uso de cupom limitado no checkout; recuperação/troca de senha; impedir remover o último admin; seed não deve recriar hospedagens de exemplo; .env no .gitignore; logout revogando sessão; state no login Google.
- P2: Validação de URL de imagem no servidor; confirmação antes de excluir cupom/foto/hospedagem.
- P2: Relatórios por período e exportação CSV; rate limiting no validate de cupom.
- P3: Split de server.py em routers (auth/settings/coupons/gallery/payments/email/admin).
