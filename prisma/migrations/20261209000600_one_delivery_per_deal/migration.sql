-- One delivery per deal. Fails if historical duplicate rows exist; resolve them
-- manually before applying.
CREATE UNIQUE INDEX "Delivery_dealId_key" ON "Delivery"("dealId");
