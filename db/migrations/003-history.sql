-- A guest's legacy order can only be recovered through staff.
UPDATE orders SET token=gen_random_uuid()::text WHERE token IS NULL;
UPDATE orders SET paid='Due' WHERE payment_method='Cash on Delivery' AND paid='Unverified';
UPDATE orders SET paid='Void' WHERE status='Cancelled' AND paid IN ('Due','Unverified');
CREATE UNIQUE INDEX IF NOT EXISTS one_use_per_image ON entries((data->>'photo')) WHERE kind IN ('review','case','claim') AND coalesce(data->>'photo','')<>'';
CREATE INDEX IF NOT EXISTS public_catalog ON products(created_at,id) WHERE archived=false;
CREATE INDEX IF NOT EXISTS pending_messages ON messages(created) WHERE state='Queued';
UPDATE products p SET details=p.details||jsonb_build_object('bn',s.bn,'bnDesc',s.descr,'bnCare',s.care)
FROM (VALUES
 ('p-101','Monstera Deliciosa','মনস্টেরা ডেলিসিওসা','দৃষ্টিনন্দন খাঁজকাটা সবুজ পাতার গাছ, সিরামিক টবসহ।','উপরের দুই ইঞ্চি মাটি শুকিয়ে গেলে পানি দিন। উজ্জ্বল পরোক্ষ আলোতে রাখুন।'),
 ('p-102','Golden Snake Plant (Sansevieria)','গোল্ডেন স্নেক প্ল্যান্ট','সোনালি কিনারার লম্বা পাতার গাছ, পোড়ামাটির টবসহ।','কম আলোয়ও মানিয়ে নেয়। পানি দেওয়ার আগে মাটি শুকিয়েছে কি না দেখুন।'),
 ('p-103','Fragrant Arabian Jasmine (Beli)','সুগন্ধি বেলি','বারান্দার জন্য সুগন্ধি সাদা ফুলের গাছ।','প্রতিদিন ৪–৬ ঘণ্টা রোদ প্রয়োজন। সার দেওয়ার সময় পণ্যের নির্দেশনা দেখুন।'),
 ('p-201','Pure Organic Vermicompost','জৈব কেঁচো সার','বাগানের মাটির জন্য দুই কেজির প্যাকেট।','উপরের মাটিতে মিশিয়ে হালকা পানি দিন। প্যাকেটের মাত্রা অনুসরণ করুন।'),
 ('p-202','Organic Seaweed Liquid Plant Food','তরল সামুদ্রিক শৈবাল সার','পাম্পসহ ৫০০ মিলি বোতল।','প্যাকেটের নির্দেশনা অনুযায়ী পানিতে মিশিয়ে ব্যবহার করুন।'),
 ('p-203','Neem Cake & Coco Peat Potting Mix','নিম খৈল ও কোকোপিট মিশ্রণ','টবের জন্য তিন কেজি মিশ্রণ।','টব বদলের সময় প্যাকেটের নির্দেশনা অনুযায়ী ব্যবহার করুন।')
) AS s(id,name,bn,descr,care) WHERE p.id=s.id AND p.name=s.name AND NOT p.details?'bn';
