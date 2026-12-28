import 'package:flutter/material.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'config.dart';
import 'theme.dart';
import 'services/favorites_manager.dart';
import 'screens/home_screen.dart';
import 'screens/welcome_screen.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await initializeDateFormatting('es');
  await Supabase.initialize(
    url: Config.supabaseUrl,
    anonKey: Config.supabaseAnonKey,
  );

  // Cargar favoritos al inicio y cada vez que cambie la sesión.
  FavoritesManager.instance.load();
  Supabase.instance.client.auth.onAuthStateChange.listen((_) {
    FavoritesManager.instance.load();
  });

  final prefs = await SharedPreferences.getInstance();
  runApp(InmobiliariaApp(
    showWelcome: !(prefs.getBool('bienvenida_vista') ?? false),
    onWelcomeDone: () => prefs.setBool('bienvenida_vista', true),
  ));
}

class InmobiliariaApp extends StatefulWidget {
  final bool showWelcome;
  final VoidCallback? onWelcomeDone;
  const InmobiliariaApp(
      {super.key, this.showWelcome = false, this.onWelcomeDone});

  @override
  State<InmobiliariaApp> createState() => _InmobiliariaAppState();
}

class _InmobiliariaAppState extends State<InmobiliariaApp> {
  late bool _welcome = widget.showWelcome;

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'Ercada',
      debugShowCheckedModeBanner: false,
      theme: buildTheme(),
      home: _welcome
          ? WelcomeScreen(onStart: () {
              widget.onWelcomeDone?.call();
              setState(() => _welcome = false);
            })
          : const HomeScreen(),
    );
  }
}
