-- CreateTable
CREATE TABLE "test_gateway_charges" (
    "reference" VARCHAR(100) NOT NULL,
    "amount" INTEGER NOT NULL,
    "status" VARCHAR(20) NOT NULL DEFAULT 'pending',
    "channel" VARCHAR(40),
    "paid_at" TIMESTAMP(3),
    "refunded" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "test_gateway_charges_pkey" PRIMARY KEY ("reference")
);
