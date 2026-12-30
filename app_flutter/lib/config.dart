// Configuración de Supabase. La anon key es pública por diseño.
class Config {
  static const supabaseUrl = 'https://ebdvhdcjwdpabhnkbhjd.supabase.co';
  static const supabaseAnonKey =
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImViZHZoZGNqd2RwYWJobmtiaGpkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODIyNjUwNjAsImV4cCI6MjA5Nzg0MTA2MH0.4RKwnmEdUr0xEayWQI9fsgxJIW6co6DVGY5PgbnSP3o';

  static const propertyImagesBucket = 'property-images';

  // URL pública de la web (para compartir inmuebles).
  static const siteUrl = 'https://ercada.com';

  /// Dirección autorizada en Supabase para cambiar la contraseña.
  static const resetUrl =
      'https://inmobiliaria-web-blush.vercel.app/restablecer';
}
