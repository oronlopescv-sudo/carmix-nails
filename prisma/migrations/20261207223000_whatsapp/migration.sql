-- Canal WhatsApp: opt-out no cliente + histórico de campanhas por WhatsApp.
ALTER TABLE "Customer" ADD COLUMN "waOptOutAt" TIMESTAMP(3);

CREATE TABLE "WaCampaign" (
    "id" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "recipients" INTEGER NOT NULL DEFAULT 0,
    "sent" INTEGER NOT NULL DEFAULT 0,
    "failed" INTEGER NOT NULL DEFAULT 0,
    "failedPhones" TEXT,
    "sentBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WaCampaign_pkey" PRIMARY KEY ("id")
);
