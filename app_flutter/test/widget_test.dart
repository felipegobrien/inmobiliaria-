// Dibuja las pantallas principales con datos simulados (sin red) y falla si
// alguna se desborda o lanza un error. Con la variable de entorno SHOTS=<carpeta>
// guarda además una imagen de cada pantalla.
import 'dart:convert';
import 'dart:io';
import 'dart:ui' as ui;
import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import 'package:inmobiliaria/main.dart';
import 'package:inmobiliaria/models/property.dart';
import 'package:inmobiliaria/services/favorites_manager.dart';
import 'package:inmobiliaria/theme.dart';
import 'package:inmobiliaria/screens/account_screen.dart';
import 'package:inmobiliaria/screens/detail_screen.dart';
import 'package:inmobiliaria/screens/favorites_screen.dart';
import 'package:inmobiliaria/screens/home_screen.dart';
import 'package:inmobiliaria/screens/my_listings_screen.dart';
import 'package:inmobiliaria/screens/plan_selection_screen.dart';
import 'package:inmobiliaria/screens/publish_screen.dart';

const _uid = '11111111-1111-1111-1111-111111111111';

// Teléfono de la cuenta simulada y contactos que recibió el servidor.
String? _phone = '3005550199';
final _inquiries = <Map<String, dynamic>>[];

Map<String, dynamic> _prop(String id, String title, int price, String place,
        String city, {String op = 'venta', String plan = 'estandar'}) =>
    {
      'id': id, 'owner_id': _uid, 'title': title, 'operation': op,
      'description': 'Espacio amplio, con buena luz natural y zona social.',
      'type': 'casa', 'status': 'activo', 'price': price, 'estrato': 5,
      'bedrooms': 4, 'bathrooms': 3, 'parking_spots': 2, 'area_m2': 280,
      'department': 'Antioquia', 'city': city, 'neighborhood': place,
      'featured': plan != 'estandar', 'plan': plan, 'ref': 1024,
      'views_count': 260, 'published_at': '2026-12-01T12:00:00Z',
      'expires_at':
          DateTime.now().add(const Duration(days: 18)).toIso8601String(),
      'property_images': [], 'property_amenities': [],
      'nearby_places': ['Parque principal'], 'inquiries': [],
      'owner': {'id': _uid, 'full_name': 'Persona Ejemplo', 'phone': '3005550100'},
    };

final _props = [
  _prop('a', 'Casa campestre con piscina', 1250000000, 'Llanogrande',
      'Rionegro', plan: 'destacado'),
  _prop('b', 'Apartamento con balcón', 485000000, 'Laureles', 'Medellín'),
  _prop('c', 'Apartaestudio amoblado', 2100000, 'Chapinero', 'Bogotá',
      op: 'arriendo'),
];

Future<http.Response> _fakeServer(http.Request r) async {
  final path = r.url.path;
  Object body = [];
  if (path.contains('/auth/')) {
    final user = {
      'id': _uid, 'aud': 'authenticated', 'email': 'correo@ejemplo.com',
      'app_metadata': {}, 'user_metadata': {'full_name': 'Persona Ejemplo'},
      'created_at': '2026-01-01T00:00:00Z',
    };
    body = {
      'access_token': 'prueba', 'token_type': 'bearer', 'expires_in': 3600,
      'refresh_token': 'prueba', 'user': user,
    };
  } else if (path.endsWith('/properties')) {
    body = r.url.queryParameters['id'] != null ? [_props.first] : _props;
  } else if (path.endsWith('/inquiries') && r.method == 'POST') {
    _inquiries.add(jsonDecode(r.body) as Map<String, dynamic>);
  } else if (path.endsWith('/favorites')) {
    body = [
      for (final p in _props) {'property_id': p['id'], 'property': p}
    ];
  } else if (path.endsWith('/plans')) {
    body = [
      {'id': 'estandar', 'name': 'Estándar', 'price': 0, 'duration_days': 30,
        'is_featured': false, 'description': 'Publicación normal por 30 días.'},
      {'id': 'destacado', 'name': 'Destacado', 'price': 20000,
        'duration_days': 30, 'is_featured': true,
        'description': 'Aparece de primero con etiqueta "Destacado".'},
    ];
  } else if (path.endsWith('/profiles')) {
    body = [
      {'id': _uid, 'role': 'cliente', 'full_name': 'Persona Ejemplo',
        'phone': _phone}
    ];
  }
  final one = (r.headers['Accept'] ?? r.headers['accept'] ?? '')
      .contains('vnd.pgrst.object');
  if (one && body is List) body = body.isEmpty ? {} : body.first as Object;
  return http.Response(jsonEncode(body), 200,
      request: r,
      headers: {
        'content-type': 'application/json; charset=utf-8',
        'content-range': '0-2/3',
      });
}

Future<void> _fonts() async {
  final root = Platform.environment['FLUTTER_ROOT'];
  if (root == null) return;
  final dir = '$root/bin/cache/artifacts/material_fonts';
  Future<void> load(String family, List<String> files) async {
    final l = FontLoader(family);
    for (final f in files) {
      final file = File('$dir/$f');
      if (!file.existsSync()) return;
      l.addFont(Future.value(ByteData.sublistView(file.readAsBytesSync())));
    }
    await l.load();
  }

  await load('Roboto', [
    'Roboto-Regular.ttf', 'Roboto-Medium.ttf', 'Roboto-Bold.ttf',
    'Roboto-Black.ttf',
  ]);
  await load('MaterialIcons', ['MaterialIcons-Regular.otf']);
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  setUpAll(() async {
    SharedPreferences.setMockInitialValues({});
    await _fonts();
    await initializeDateFormatting('es');
    await Supabase.initialize(
      url: 'http://localhost',
      anonKey: 'prueba',
      httpClient: MockClient(_fakeServer),
      authOptions: const FlutterAuthClientOptions(
        localStorage: EmptyLocalStorage(),
        detectSessionInUri: false,
        autoRefreshToken: false,
      ),
    );
  });

  Future<void> show(WidgetTester t, String name, Widget screen,
      {bool login = true,
      bool app = false,
      Future<void> Function()? then}) async {
    final auth = Supabase.instance.client.auth;
    await t.runAsync(() async {
      if (login && auth.currentUser == null) {
        await auth.signInWithPassword(
            email: 'correo@ejemplo.com', password: 'prueba');
      } else if (!login && auth.currentUser != null) {
        await auth.signOut();
      }
      await FavoritesManager.instance.load();
    });
    for (final size in const [Size(390, 844), Size(320, 600)]) {
      t.view.devicePixelRatio = 1.5;
      t.view.physicalSize = size * 1.5;
      addTearDown(t.view.reset);
      final key = GlobalKey();
      await t.pumpWidget(RepaintBoundary(
        key: key,
        child: app
            ? screen
            : MaterialApp(
                debugShowCheckedModeBanner: false,
                theme: buildTheme(),
                home: KeyedSubtree(key: UniqueKey(), child: screen)),
      ));
      for (var i = 0; i < 4; i++) {
        await t.runAsync(
            () => Future<void>.delayed(const Duration(milliseconds: 40)));
        await t.pump(const Duration(milliseconds: 400));
      }
      if (then != null) {
        await then();
        await t.pump();
        await t.pump(const Duration(milliseconds: 600));
      }
      expect(t.takeException(), isNull, reason: '$name en $size');
      final out = Platform.environment['SHOTS'];
      if (out != null) {
        await t.runAsync(() async {
          final box =
              key.currentContext!.findRenderObject()! as RenderRepaintBoundary;
          final img = await box.toImage(pixelRatio: 1.5);
          final data = await img.toByteData(format: ui.ImageByteFormat.png);
          File('$out/${name}_${size.width.toInt()}.png')
              .writeAsBytesSync(data!.buffer.asUint8List());
        });
      }
      await t.pumpWidget(const SizedBox());
      await t.pump(const Duration(seconds: 1));
    }
  }

  testWidgets('Cuenta: ingreso', (t) async {
    await show(t, '10_ingreso', const AccountScreen(), login: false);
    expect(Supabase.instance.client.auth.currentUser, isNull);
  });

  testWidgets('Publicar sin sesión: explica y lleva a crear cuenta', (t) async {
    await show(t, '12_publicar_sin_sesion', const PlanSelectionScreen(),
        login: false,
        then: () async => expect(
            find.text('Publicar gratis').hitTestable(), findsOneWidget));
    await show(t, '13_publicar_a_cuenta', const HomeScreen(), login: false,
        then: () async {
      await t.tap(find.text('Publicar'));
      await t.pump(const Duration(milliseconds: 400));
      await t.tap(find.text('Publicar gratis').hitTestable());
      await t.pump(const Duration(milliseconds: 400));
      expect(
          find.widgetWithText(TextField, 'Nombre completo'), findsOneWidget);
    });
  });

  testWidgets('Portada abre el buscador y avisa que ya se vio', (t) async {
    var seen = false;
    await t.pumpWidget(InmobiliariaApp(
        showWelcome: true, onWelcomeDone: () => seen = true));
    await t.tap(find.text('Buscar inmuebles'));
    await t.pump();
    expect(seen, isTrue);
    expect(find.byType(HomeScreen), findsOneWidget);
    await t.pumpWidget(const SizedBox());
    await t.pump(const Duration(seconds: 1));
  });

  testWidgets('Portada', (t) async {
    await show(t, '01_portada', const InmobiliariaApp(showWelcome: true),
        app: true);
  });

  testWidgets('Buscar', (t) async {
    await show(t, '02_buscar', const HomeScreen());
  });

  testWidgets('Filtros', (t) async {
    await show(t, '03_filtros', const HomeScreen(),
        then: () => t.tap(find.text('Filtros').first));
  });

  testWidgets('Detalle: el contacto queda fijo abajo', (t) async {
    await show(t, '05_detalle', const DetailScreen(propertyId: 'a'),
        then: () async => expect(
            find.text('Ver datos de contacto').hitTestable(), findsOneWidget));
  });

  testWidgets('Contacto con sesión: sin formulario', (t) async {
    _inquiries.clear();
    await show(t, '14_contacto', const DetailScreen(propertyId: 'a'),
        then: () async {
      await t.tap(find.text('Ver datos de contacto'));
      for (var i = 0; i < 4; i++) {
        await t.runAsync(
            () => Future<void>.delayed(const Duration(milliseconds: 40)));
        await t.pump(const Duration(milliseconds: 300));
      }
      expect(find.text('Completa tus datos'), findsNothing);
      expect(find.text('Escribir por WhatsApp'), findsOneWidget);
    });
    expect(_inquiries.first['phone'], '3005550199');
    expect(_inquiries.first['name'], 'Persona Ejemplo');
  });

  testWidgets('Contacto con sesión sin teléfono: pide solo ese dato',
      (t) async {
    _phone = null;
    addTearDown(() => _phone = '3005550199');
    await show(t, '15_contacto_sin_telefono',
        const DetailScreen(propertyId: 'a'), then: () async {
      await t.tap(find.text('Ver datos de contacto'));
      for (var i = 0; i < 4; i++) {
        await t.runAsync(
            () => Future<void>.delayed(const Duration(milliseconds: 40)));
        await t.pump(const Duration(milliseconds: 300));
      }
      expect(find.text('Solo falta tu teléfono'), findsOneWidget);
      expect(find.widgetWithText(TextField, 'Tu nombre'), findsNothing);
    });
  });

  testWidgets('Favoritos', (t) async {
    await show(t, '06_favoritos', const FavoritesScreen(),
        then: () async =>
            expect(find.text('Casa campestre con piscina'), findsOneWidget));
  });

  testWidgets('Planes', (t) async {
    await show(t, '07_planes', const PlanSelectionScreen(),
        then: () async => expect(find.text('Destacado'), findsOneWidget));
  });

  testWidgets('Publicar', (t) async {
    await show(
        t,
        '08_publicar',
        PublishScreen(
            plan: Plan(
                id: 'destacado', name: 'Destacado', price: 20000,
                durationDays: 30, isFeatured: true)));
  });

  testWidgets('Mis publicaciones', (t) async {
    await show(t, '09_publicaciones', const MyListingsScreen(),
        then: () async => expect(find.text('Inmuebles'), findsOneWidget));
  });

  testWidgets('Mi cuenta', (t) async {
    await show(t, '11_mi_cuenta', const AccountScreen());
  });
}
