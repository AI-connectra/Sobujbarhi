CREATE TABLE lots (
 id bigserial PRIMARY KEY, product text NOT NULL REFERENCES products(id), batch text NOT NULL,
 opening boolean NOT NULL DEFAULT false, purchase text UNIQUE REFERENCES entries(id), received timestamptz NOT NULL DEFAULT clock_timestamp(),
 units int NOT NULL CHECK(units>0), remaining int NOT NULL CHECK(remaining BETWEEN 0 AND units),
 cost int NOT NULL CHECK(cost>=0)
);
CREATE INDEX available_lots ON lots(product,id) WHERE remaining>0;
INSERT INTO lots(product,batch,units,remaining,cost,opening) SELECT id,'Opening balance',stock,stock,cost,true FROM products WHERE stock>0;
CREATE TABLE folders(name text PRIMARY KEY);
INSERT INTO folders VALUES ('Unfiled');
ALTER TABLE photos ADD COLUMN folder text NOT NULL DEFAULT 'Unfiled' REFERENCES folders(name), ADD COLUMN filename text NOT NULL DEFAULT 'Photo';
CREATE TABLE journal(
 id bigserial PRIMARY KEY, day date NOT NULL DEFAULT (now() AT TIME ZONE 'Asia/Dhaka')::date,
 debit text NOT NULL, credit text NOT NULL CHECK(credit<>debit), amount bigint NOT NULL CHECK(amount>0),
 memo text NOT NULL, actor text
);
CREATE INDEX journal_date ON journal(day,id);
CREATE FUNCTION post_pair(dr text, cr text, amount_bdt bigint, reason text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
 IF amount_bdt>0 THEN INSERT INTO journal(debit,credit,amount,memo) VALUES(dr,cr,amount_bdt,reason);
 ELSIF amount_bdt<0 THEN INSERT INTO journal(debit,credit,amount,memo) VALUES(cr,dr,-amount_bdt,reason);
 END IF;
END $$;
SELECT post_pair('Inventory','Opening equity',sum(remaining::bigint*cost)::bigint,'Opening inventory') FROM lots;
SELECT post_pair('Opening equity','Payables',(data->>'qty')::bigint*(data->>'unitCost')::bigint-(data->>'paid')::bigint,'Opening purchase '||id) FROM entries WHERE kind='purchase' AND (data->>'received')::boolean;
SELECT post_pair('Supplier advances','Opening equity',(data->>'paid')::bigint,'Opening advance '||id) FROM entries WHERE kind='purchase' AND NOT (data->>'received')::boolean;
UPDATE orders SET extra=extra||jsonb_build_object('fifoCost',coalesce((SELECT sum(coalesce((i->>'cost')::bigint,0)*(i->>'qty')::bigint) FROM jsonb_array_elements(items) i),0)) WHERE status IN ('Pending','Processing','Shipped');
SELECT post_pair('Reserved stock','Opening equity',(extra->>'fifoCost')::bigint,'Opening reserve '||id) FROM orders WHERE status IN ('Pending','Processing','Shipped');
SELECT post_pair('Opening equity','Customer deposits',total,'Opening deposit '||id) FROM orders WHERE (paid='Paid' AND status<>'Delivered') OR paid='Refund due';
SELECT post_pair('Receivables','Opening equity',total,'Opening receivable '||id) FROM orders WHERE status='Delivered' AND paid='Due';
CREATE FUNCTION order_posting() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF coalesce((NEW.extra->>'sandbox')::boolean,false) THEN RETURN NEW; END IF;
 IF NEW.paid='Paid' AND OLD.paid<>'Paid' THEN
   PERFORM post_pair('Cash',CASE WHEN OLD.status='Delivered' THEN 'Receivables' ELSE 'Customer deposits' END,NEW.total,NEW.id||' collection');
 END IF;
 IF NEW.status='Delivered' AND OLD.status<>'Delivered' THEN
   PERFORM post_pair(CASE WHEN NEW.paid='Paid' THEN 'Customer deposits' ELSE 'Receivables' END,'Sales',NEW.total,NEW.id||' delivery');
   PERFORM post_pair('Cost of sales','Reserved stock',(NEW.extra->>'fifoCost')::bigint,NEW.id||' fulfillment');
 END IF;
 IF NEW.paid='Refunded' AND OLD.paid IN ('Paid','Refund due') THEN
   PERFORM post_pair(CASE WHEN NEW.status='Delivered' THEN 'Sales returns' ELSE 'Customer deposits' END,'Cash',NEW.total,NEW.id||' refund');
 END IF;
 PERFORM post_pair('Shipping','Cash',NEW.shipping_cost-OLD.shipping_cost,NEW.id||' courier');
 RETURN NEW;
END $$;
CREATE TRIGGER lifecycle AFTER UPDATE ON orders FOR EACH ROW EXECUTE FUNCTION order_posting();
