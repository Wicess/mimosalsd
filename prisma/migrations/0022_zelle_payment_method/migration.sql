-- Zelle joins the payment methods an order can be placed with.
ALTER TYPE "PaymentMethod" ADD VALUE IF NOT EXISTS 'ZELLE';
