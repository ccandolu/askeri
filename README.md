# Gözcü V2 Web
ZIP içeriğini GitHub deposunun köküne yükleyin. index.html ile dem/ aynı seviyede kalmalı. Settings → Pages → Deploy from a branch → main → / (root) → Save. Derleme gerekmez. İlk açılışta önbellek için bağlantı gerekir. iPhone Safari'de Paylaş → Ana Ekrana Ekle ile kullanabilirsiniz.

Açılış haritası Anamur merkezlidir. GPS simgesine dokunarak konum izni verin. Uygulama ön planda açıkken rota kaydeder. Sensörler tarayıcıya göre değişir. SOS otomatik yardım çağırmaz. Konum ve notlar tarayıcının yerel depolamasında şifrelenmeden saklanır. Aynı github.io alanındaki diğer sayfalar bu verilere erişebilir. Site verileri silinirse kayıtlar da silinir.

Çevrimdışı kullanım uygulama, rehber ve kaydedilmiş kabartma alanlarıyla sınırlıdır. Çevrimiçi servisler görüntülenen bölgeyi alabilir. Arazi verisi Mapzen Terrarium https://registry.opendata.aws/terrain-tiles/ ve https://github.com/tilezen/joerd/blob/master/docs/attribution.md . Güncellemelerde sw.js içindeki önbellek sürümünü değiştirin.

## V2
Ana sayfadaki FIELD düğmesinden mod seçin. Üst sağ düğmeyle veya başlığı aşağı sürükleyerek kontrol merkezini açın. Ayarlar içinden tema, kısayol ve ekran PIN’i yönetilir. Ekran kilidi yalnızca arayüzü gizler. Verileri şifrelemez ve güvenli kimlik doğrulama sağlamaz. Hassas kayıtları ortak bir alan adında tutmayın.

V1 ile aynı adreste dosyaları değiştirin. Tüm açık sekmeleri kapatıp yeniden açın. Tarayıcı verilerini silmeyin. Güncellemeden önce JSON ve GPX dışa aktarımı önerilir.
Sistem, pil ve sensör desteği tarayıcıya göre değişir. GPS geçmişi konum açıkken son 90 örneği tutar. Kayıt ön planda çalışır. Gösterilen pil süresi varsa tarayıcı tahminidir. Hatırlatma uygulama açıkken çalışır. İlaç takibi için güvenilir alarm değildir. Medya yerel IndexedDB deposundadır, JSON aktarımına dahil değildir. PDF için yazdırma menüsünü kullanın.
ISS konumu CelesTrak TLE verisinden satellite.js ile hesaplanır. Geçiş, harita merkezine göre bir dakika aralıklı ufuk üstü tahminidir. Depremler USGS 2.5_day akışından gelir. Ağ ve CORS erişimine bağlıdır. Deprem ve hava ekranları alarm değildir.
Bildirim notunun kaynağı https://his.saglik.gov.tr/tr/ilkyardim/ilk-yardimin-temel-uygulamalari
Bu sürümde biyometri, canlı ekip bağlantısı, yapay zekâ, 3D yörünge küresi, yıldız atlası, yangın ve yıldırım akışları, yağış radarı, arka plan bildirimleri ve tam ilk yardım kütüphanesi bulunmaz. Türkçe arayüz. Harita ve sağlık özellikleri profesyonel kullanım için doğrulanmadı.
