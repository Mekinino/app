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
- **Galeria de fotos**: CRUD no admin, exibida na home.
- Testado end-to-end: 100% backend (43/43) + frontend.

## Backlog / Next
- P1: E-mail de confirmação (Resend) com comprovante/ingresso PDF.
- P2: Confirmação antes de excluir cupom/foto; validação de URL de imagem; uniqueness de código no PUT de cupom.
- P2: Relatórios por período e exportação CSV; rate limiting no login e no validate de cupom.
