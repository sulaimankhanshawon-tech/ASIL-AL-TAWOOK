-- ASIL AL TAWOOK starter menu seed
-- Safe to run more than once. Unconfirmed prices are stored as 0 and items are hidden
-- from customers (is_available=false) until the admin confirms price and availability.
begin;

insert into public.menu_categories (name_en, name_ar, sort_order, is_active)
select v.name_en, v.name_ar, v.sort_order, true
from (values
  ('Main Dishes','الأطباق الرئيسية',1),
  ('Salads','السلطات',2),
  ('Sides','الطلبات الجانبية',3),
  ('Sandwiches','السندويشات',4),
  ('Sauces','الصلصات',5),
  ('Drinks','المشروبات',6)
) as v(name_en,name_ar,sort_order)
where not exists (
  select 1 from public.menu_categories c
  where c.name_en = v.name_en and c.name_ar = v.name_ar
);

with seed(category_en,name_en,name_ar,price_sar,available,sort_order,description_en,description_ar) as (
 values
 ('Main Dishes','Tawook with rice','طاووق مع الرز',25.00,true,1,'',''),
 ('Main Dishes','Tawook with fries and sauce','طاووق مع بطاطس وصوص',0.00,false,2,'580 cal · Price to be set in admin','580 سعرة حرارية · يرجى تحديد السعر من لوحة الإدارة'),
 ('Main Dishes','Protein plate – 3 skewers','طبق بروتين – 3 أسياخ',0.00,false,3,'720 cal · Price to be set in admin','720 سعرة حرارية · يرجى تحديد السعر من لوحة الإدارة'),
 ('Main Dishes','Tawook with white pasta','طاووق مع مكرونة بيضاء',0.00,false,4,'Price to be set in admin','يرجى تحديد السعر من لوحة الإدارة'),
 ('Salads','Rocca salad','سلطة جرجير',15.00,true,1,'120 cal','120 سعرة حرارية'),
 ('Salads','Tawook Caesar salad','سيزر طاووق',0.00,false,2,'270 cal · Price to be set in admin','270 سعرة حرارية · يرجى تحديد السعر من لوحة الإدارة'),
 ('Sides','Fresh fries','بطاطس طازجة',0.00,false,1,'Price to be set in admin','يرجى تحديد السعر من لوحة الإدارة'),
 ('Sides','White rice','رز أبيض',0.00,false,2,'500 cal · Price to be set in admin','500 سعرة حرارية · يرجى تحديد السعر من لوحة الإدارة'),
 ('Sides','Mexican rice','رز مكسيكي',0.00,false,3,'530 cal · Price to be set in admin','530 سعرة حرارية · يرجى تحديد السعر من لوحة الإدارة'),
 ('Sides','Extra skewer','إضافة سيخ',0.00,false,4,'220 cal · Price to be set in admin','220 سعرة حرارية · يرجى تحديد السعر من لوحة الإدارة'),
 ('Sauces','Garlic','ثوم',0.00,false,1,'140 cal · Price to be set in admin','140 سعرة حرارية · يرجى تحديد السعر من لوحة الإدارة'),
 ('Sauces','Cocktail','كوكتيل',0.00,false,2,'111 cal · Price to be set in admin','111 سعرة حرارية · يرجى تحديد السعر من لوحة الإدارة'),
 ('Sauces','Spicy','حار',0.00,false,3,'120 cal · Price to be set in admin','120 سعرة حرارية · يرجى تحديد السعر من لوحة الإدارة'),
 ('Sauces','Dakkous','دقوس',0.00,false,4,'110 cal · Price to be set in admin','110 سعرة حرارية · يرجى تحديد السعر من لوحة الإدارة'),
 ('Sauces','Tahini','طحينة',0.00,false,5,'165 cal · Price to be set in admin','165 سعرة حرارية · يرجى تحديد السعر من لوحة الإدارة'),
 ('Sauces','Barbecue','باربكيو',0.00,false,6,'165 cal · Price to be set in admin','165 سعرة حرارية · يرجى تحديد السعر من لوحة الإدارة'),
 ('Drinks','Fresh pomegranate juice','عصير رمان طازج',0.00,false,1,'134 cal · Price to be set in admin','134 سعرة حرارية · يرجى تحديد السعر من لوحة الإدارة'),
 ('Drinks','Arwa water','مياه أروى',0.00,false,2,'0 cal · Price to be set in admin','0 سعرة حرارية · يرجى تحديد السعر من لوحة الإدارة')
)
insert into public.menu_items
(category_id,name_en,name_ar,description_en,description_ar,price_sar,is_available,sort_order)
select c.id,s.name_en,s.name_ar,s.description_en,s.description_ar,s.price_sar,s.available,s.sort_order
from seed s
join public.menu_categories c on c.name_en=s.category_en
where not exists (
 select 1 from public.menu_items m
 where m.category_id=c.id and m.name_en=s.name_en and m.name_ar=s.name_ar
);

commit;
