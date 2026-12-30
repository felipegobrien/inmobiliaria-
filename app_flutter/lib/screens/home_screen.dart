import 'dart:async';
import 'package:flutter/material.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import '../theme.dart';
import '../services/app_events.dart';
import '../services/supabase_service.dart';
import 'search_screen.dart';
import 'favorites_screen.dart';
import 'plan_selection_screen.dart';
import 'my_listings_screen.dart';
import 'account_screen.dart';

class HomeScreen extends StatefulWidget {
  const HomeScreen({super.key});

  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  int _index = 0;
  // Vino de Publicar a crear su cuenta: al entrar, vuelve a Publicar.
  bool _backToPublish = false;
  late final StreamSubscription<AuthState> _authSub;

  @override
  void initState() {
    super.initState();
    signUpRequest.addListener(_openSignUp);
    _authSub = supabase.auth.onAuthStateChange.listen((s) {
      if (s.event == AuthChangeEvent.signedIn && _backToPublish && mounted) {
        setState(() {
          _backToPublish = false;
          _index = 2;
        });
      }
    });
  }

  void _openSignUp() => setState(() {
        _backToPublish = true;
        _index = 4;
      });

  @override
  void dispose() {
    signUpRequest.removeListener(_openSignUp);
    _authSub.cancel();
    super.dispose();
  }

  final _screens = const [
    SearchScreen(),
    FavoritesScreen(),
    PlanSelectionScreen(),
    MyListingsScreen(),
    AccountScreen(),
  ];

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: IndexedStack(index: _index, children: _screens),
      bottomNavigationBar: NavigationBar(
        selectedIndex: _index,
        onDestinationSelected: (i) {
          setState(() {
            _index = i;
            _backToPublish = false;
          });
          bumpRefresh();
        },
        destinations: const [
          NavigationDestination(
            icon: Icon(Icons.search),
            label: 'Buscar',
          ),
          NavigationDestination(
            icon: Icon(Icons.favorite_border),
            selectedIcon: Icon(Icons.favorite, color: AppColors.primary),
            label: 'Favoritos',
          ),
          NavigationDestination(
            icon: Icon(Icons.add_circle_outline),
            selectedIcon: Icon(Icons.add_circle, color: AppColors.primary),
            label: 'Publicar',
          ),
          NavigationDestination(
            icon: Icon(Icons.dashboard_outlined),
            selectedIcon: Icon(Icons.dashboard, color: AppColors.primary),
            label: 'Mis avisos',
          ),
          NavigationDestination(
            icon: Icon(Icons.person_outline),
            selectedIcon: Icon(Icons.person, color: AppColors.primary),
            label: 'Cuenta',
          ),
        ],
      ),
    );
  }
}
