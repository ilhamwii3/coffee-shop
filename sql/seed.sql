-- Seed categories
insert into menu_categories (name, slug, sort_order) values
('Coffee','coffee',1),
('Non Coffee','non-coffee',2),
('Tea','tea',3),
('Milk Based','milk-based',4),
('Dessert','dessert',5),
('Snack','snack',6),
('Main Course','main-course',7)
on conflict do nothing;

-- Seed sample rewards
insert into rewards (name, description, type) values
('1 Kopi Gratis','Tukar dengan 1 kopi ukuran regular', 'free_item'),
('1 Snack Gratis','Tukar dengan 1 snack pilihan', 'free_item'),
('Diskon Rp10.000','Potongan harga Rp10.000', 'discount')
on conflict do nothing;

-- Cafe settings
update cafe_settings set
  cafe_name = 'Coffee Shop',
  address = 'Jl. Contoh No. 123, Jakarta',
  whatsapp = '6281234567890',
  open_hours = 'Setiap hari 08:00 - 22:00',
  description = 'Coffee Shop - tempat ngopi favorit dengan biji kopi pilihan.',
  membership_target = 10;
