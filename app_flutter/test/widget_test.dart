// Dibuja las pantallas principales con datos simulados (sin red) y falla si
// alguna se desborda o lanza un error. Con la variable de entorno SHOTS=<carpeta>
// guarda además una imagen de cada pantalla.
import 'dart:convert';
import 'dart:io';
import 'dart:ui' as ui;
import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:flutter_svg/flutter_svg.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import 'package:inmobiliaria/main.dart';
import 'package:inmobiliaria/models/property.dart';
import 'package:inmobiliaria/services/favorites_manager.dart';
import 'package:inmobiliaria/services/supabase_service.dart';
import 'package:inmobiliaria/theme.dart';
import 'package:inmobiliaria/screens/account_screen.dart';
import 'package:inmobiliaria/screens/agency_domain_screen.dart';
import 'package:inmobiliaria/screens/agency_panel_screen.dart';
import 'package:inmobiliaria/screens/agency_register_screen.dart';
import 'package:inmobiliaria/screens/agency_screen.dart';
import 'package:inmobiliaria/screens/agency_site_screen.dart';
import 'package:inmobiliaria/screens/detail_screen.dart';
import 'package:inmobiliaria/screens/favorites_screen.dart';
import 'package:inmobiliaria/screens/home_screen.dart';
import 'package:inmobiliaria/screens/my_listings_screen.dart';
import 'package:inmobiliaria/screens/payment_screen.dart';
import 'package:inmobiliaria/screens/plan_selection_screen.dart';
import 'package:inmobiliaria/screens/publish_screen.dart';

const _uid = '11111111-1111-1111-1111-111111111111';

// Teléfono de la cuenta simulada y contactos que recibió el servidor.
String? _phone = '3005550199';
final _inquiries = <Map<String, dynamic>>[];
Map<String, dynamic> _agency = {}; // datos extra si la cuenta es inmobiliaria

// Pagos simulados: lo que pidió la app y el estado que responde Wompi.
final _payments = <Map<String, dynamic>>[];
String _payStatus = 'PENDING';
bool _payReady = true;

// Solicitudes de inmobiliaria que recibió el servidor simulado.
final _agencyRequests = <Map<String, dynamic>>[];
// Personalizaciones guardadas, y si el servidor debe fallar.
final _sites = <Map<String, dynamic>>[];
bool _siteFails = false;

// Dominio de la inmobiliaria en el servidor simulado.
Map<String, dynamic> _domain = {'domain': null};
// Wompi entrega el QR como SVG.
final _svgQr = 'data:image/svg+xml;base64,${base64Encode(utf8.encode('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 7 7"><path d="M0 0h3v3H0zM4 0h3v3H4zM0 4h3v3H0zM4 4h1v1H4zM6 5h1v2H6z"/></svg>'))}';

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
  } else if (path.endsWith('/functions/v1/dominios')) {
    final b = jsonDecode(r.body) as Map<String, dynamic>;
    if (b['domain'] == 'usado.com') {
      return http.Response(
          jsonEncode({'error': 'Ese dominio ya lo está usando otra inmobiliaria.'}),
          400,
          request: r,
          headers: {'content-type': 'application/json; charset=utf-8'});
    }
    if (b['action'] == 'save') {
      _domain = {
        'domain': b['domain'], 'status': 'pendiente',
        'records': [
          {'type': 'A', 'name': '@', 'value': '192.0.2.10', 'ok': false},
          {'type': 'CNAME', 'name': 'www',
            'value': '1a2b3c4d5e6f7a8b.vercel-dns-017.example', 'ok': true},
        ],
      };
    }
    if (b['action'] == 'remove') _domain = {'domain': null};
    body = _domain;
  } else if (path.endsWith('/functions/v1/wompi')) {
    final b = jsonDecode(r.body) as Map<String, dynamic>;
    if (!_payReady) {
      return http.Response(
          jsonEncode({'error': 'Los pagos todavía no están activos.'}), 400,
          request: r,
          headers: {'content-type': 'application/json; charset=utf-8'});
    }
    if (b['action'] == 'create') _payments.add(b);
    body = b['action'] == 'config'
        ? {
            'test': true, 'apiUrl': 'http://localhost', 'publicKey': 'x',
            'price': 20000, 'terms': 'http://t', 'dataTerms': 'http://d',
            'methods': ['BANCOLOMBIA_QR', 'BANCOLOMBIA_TRANSFER', 'PSE', 'CARD'],
            'banks': [{'code': '1', 'name': 'Banco de prueba'}],
          }
        : {
            'reference': 'ERC-1', 'status': _payStatus, 'bankUrl': null,
            'qrImage': b['method'] == 'BANCOLOMBIA_QR' ? _svgQr : null,
          };
  } else if (path.endsWith('/properties')) {
    body = r.url.queryParameters['id'] != null ? [_props.first] : _props;
  } else if (path.endsWith('/inquiries') && r.method == 'POST') {
    _inquiries.add(jsonDecode(r.body) as Map<String, dynamic>);
  } else if (path.endsWith('/agency_requests')) {
    if (r.method == 'POST') {
      _agencyRequests.add({
        ...jsonDecode(r.body) as Map<String, dynamic>, 'status': 'pendiente',
      });
    }
    body = _agencyRequests.reversed.toList();
  } else if (path.endsWith('/agency_sites')) {
    if (_siteFails) return http.Response('{}', 500, request: r);
    if (r.method == 'POST') {
      _sites.add(jsonDecode(r.body) as Map<String, dynamic>);
    }
    body = _sites.reversed.take(1).toList();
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
        'phone': _phone, ..._agency}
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

  testWidgets('Registro: avisa que la cuenta quedó creada', (t) async {
    await show(t, '36_cuenta_creada', const AccountScreen(), login: false,
        then: () async {
      // La segunda medida empieza otra vez sin sesión.
      if (Supabase.instance.client.auth.currentUser != null) {
        await t.runAsync(() => Supabase.instance.client.auth.signOut());
        await t.pump(const Duration(milliseconds: 400));
      }
      await t.tap(find.text('Crear cuenta').first);
      await t.pump(const Duration(milliseconds: 400));
      Finder field(String hint) => find.byWidgetPredicate(
          (w) => w is TextField && w.decoration?.hintText == hint);
      await t.enterText(field('Nombre completo'), 'Persona Ejemplo');
      await t.enterText(field('Correo electrónico'), 'correo@ejemplo.com');
      await t.enterText(field('Contraseña'), 'prueba123');
      final send = find.widgetWithText(ElevatedButton, 'Crear cuenta');
      await t.ensureVisible(send);
      await t.pump();
      await t.tap(send);
      for (var i = 0; i < 5; i++) {
        await t.runAsync(
            () => Future<void>.delayed(const Duration(milliseconds: 40)));
        await t.pump(const Duration(milliseconds: 400));
      }
      expect(find.text('Tu cuenta quedó creada'), findsOneWidget);
      expect(find.textContaining('correo@ejemplo.com'), findsWidgets);
    });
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

  testWidgets('Pago: QR primero, exige aceptar y se confirma solo', (t) async {
    _payments.clear();
    await show(t, '16_pago', const PaymentScreen(propertyId: 'a'),
        then: () async {
      expect(find.text('Generar QR'), findsNothing);
      await t.tap(find.byType(Checkbox));
      await t.pump();
      expect(find.text('Generar QR'), findsOneWidget);
    });
    await show(t, '17_pago_qr', const PaymentScreen(propertyId: 'a'),
        then: () async {
      _payStatus = 'PENDING';
      await t.tap(find.byType(Checkbox));
      await t.pump();
      await t.ensureVisible(find.text('Generar QR'));
      await t.pump();
      await t.tap(find.text('Generar QR'));
      for (var i = 0; i < 3; i++) {
        await t.runAsync(
            () => Future<void>.delayed(const Duration(milliseconds: 40)));
        await t.pump();
      }
      expect(find.text('Escanea y paga'), findsOneWidget);
      expect(find.byType(SvgPicture), findsOneWidget);
      if (t.view.physicalSize.width > 500) return; // la foto queda con el QR
      _payStatus = 'APPROVED';
      for (var i = 0;
          i < 30 && find.text('¡Pago aprobado!').evaluate().isEmpty;
          i++) {
        await t.pump(const Duration(seconds: 1));
        await t.runAsync(
            () => Future<void>.delayed(const Duration(milliseconds: 40)));
        await t.pump();
      }
      expect(find.text('¡Pago aprobado!'), findsOneWidget);
      _payStatus = 'PENDING';
    });
    expect(_payments.first['method'], 'BANCOLOMBIA_QR');
    expect(_payments.first['accepted'], true);
    expect(_payments.first.containsKey('amount'), false);
  });

  testWidgets('Pago: los otros medios piden sus datos', (t) async {
    for (final (name, title) in [
      ('18_pago_pse', 'PSE'),
      ('19_pago_tarjeta', 'Tarjeta')
    ]) {
      _payments.clear();
      await show(t, name, const PaymentScreen(propertyId: 'a'),
          then: () async {
        await t.tap(find.byType(Checkbox));
        await t.pump();
        await t.scrollUntilVisible(find.text(title), 120,
            scrollable: find.byType(Scrollable).first);
        await t.ensureVisible(find.text(title));
        await t.pump();
        await t.tap(find.text(title));
        await t.pump();
        final button = find.text('Pagar con $title');
        await t.scrollUntilVisible(button, 120,
            scrollable: find.byType(Scrollable).first);
        await t.ensureVisible(button);
        await t.pump();
        await t.tap(button);
        await t.pump();
        expect(find.text('Revisa este dato'), findsWidgets);
      });
      expect(_payments, isEmpty);
    }
  });

  testWidgets('Pago: sin Wompi configurado lo explica', (t) async {
    _payReady = false;
    await show(t, '20_pago_no_disponible', const PaymentScreen(propertyId: 'a'),
        then: () async {
      expect(find.text('No se puede pagar ahora'), findsOneWidget);
      expect(find.textContaining('todavía no están activos'), findsOneWidget);
    });
    _payReady = true;
  });

  testWidgets('Inmobiliaria: exige los datos, envía y muestra el estado',
      (t) async {
    await show(t, '21_inmobiliaria', const AgencyRegisterScreen(),
        then: () async {
      _agencyRequests.clear();
      final send = find.text('Enviar solicitud');
      await t.scrollUntilVisible(send, 200,
          scrollable: find.byType(Scrollable).first);
      await t.tap(send);
      await t.pump();
      expect(_agencyRequests, isEmpty);
      await t.drag(find.byType(ListView), const Offset(0, 900));
      await t.pump(const Duration(milliseconds: 400));
    });
    await show(t, '22_inmobiliaria_estado', const AgencyRegisterScreen(),
        then: () async {
      _agencyRequests.clear();
      Finder field(String l) => find.widgetWithText(TextField, l);
      for (final (label, text) in [
        ('Nombre de la inmobiliaria *', 'Inmobiliaria Ejemplo'),
        ('Ciudad *', 'Medellín'),
      ]) {
        await t.scrollUntilVisible(field(label), 100,
            scrollable: find.byType(Scrollable).first);
        await t.enterText(field(label), text);
      }
      final send = find.text('Enviar solicitud');
      await t.scrollUntilVisible(send, 200,
          scrollable: find.byType(Scrollable).first);
      await t.tap(send);
      for (var i = 0; i < 4; i++) {
        await t.runAsync(
            () => Future<void>.delayed(const Duration(milliseconds: 40)));
        await t.pump(const Duration(milliseconds: 100));
      }
      expect(_agencyRequests.single['company'], 'Inmobiliaria Ejemplo');
      expect(_agencyRequests.single['phone'], '3005550199');
      expect(find.text('En revisión'), findsOneWidget);
      _agencyRequests.clear();
    });
    _agencyRequests.clear();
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

  testWidgets('Inmobiliaria activa: cuenta, panel y página pública', (t) async {
    _agency = {
      'role': 'inmobiliaria', 'company': 'Inmobiliaria Ejemplo',
      'agency_slug': 'inmobiliaria-ejemplo', 'verified': true,
      'agency_promo_until':
          DateTime.now().add(const Duration(days: 80)).toIso8601String(),
    };
    addTearDown(() => _agency = {});
    await show(t, '23_inmo_cuenta', const AccountScreen(),
        then: () async =>
            expect(find.text('Panel de mi inmobiliaria'), findsOneWidget));
    await show(t, '24_inmo_panel', const AgencyPanelScreen(),
        then: () async {
      expect(find.text('inmobiliaria-ejemplo.ercada.com'), findsOneWidget);
      expect(find.text('Personalizar mi página'), findsOneWidget);
    });
    await show(t, '25_inmo_panel_abajo', const AgencyPanelScreen(),
        then: () async {
      await t.drag(find.byType(ListView).first, const Offset(0, -900));
      await t.pump(const Duration(milliseconds: 600));
    });
    await show(t, '26_inmo_publica',
        const AgencyScreen(ownerId: _uid, name: 'Inmobiliaria Ejemplo'),
        then: () async =>
            expect(find.text('3 inmuebles publicados'), findsOneWidget));
  });

  testWidgets('Inmobiliaria: personalizar su página', (t) async {
    _agency = {
      'role': 'inmobiliaria', 'company': 'Inmobiliaria Ejemplo',
      'agency_slug': 'inmobiliaria-ejemplo', 'city': 'Medellín',
      'bio': 'Somos un equipo de Medellín.',
    };
    addTearDown(() {
      _agency = {};
      _siteFails = false;
    });
    final screen = AgencySiteScreen(profile: {'id': _uid, ..._agency});
    Future<void> settle() async {
      for (var i = 0; i < 3; i++) {
        await t.runAsync(
            () => Future<void>.delayed(const Duration(milliseconds: 40)));
        await t.pump(const Duration(milliseconds: 400));
      }
    }

    Future<void> tap(Finder f) async {
      await t.ensureVisible(f);
      await t.pump();
      await t.tap(f);
      await t.pump();
    }

    ElevatedButton save() =>
        t.widget<ElevatedButton>(find.byType(ElevatedButton));

    await t.runAsync(() async {
      final c = GlobalKey();
      await t.pumpWidget(SizedBox(key: c));
      for (final x in [
        'clasico', 'portada', 'elegante', 'nocturno', 'vibrante', 'catalogo'
      ]) {
        await precacheImage(
            AssetImage('assets/temas/$x.webp'), c.currentContext!);
      }
    });
    await show(t, '27_inmo_pagina', screen, then: () async {
      expect(save().onPressed, isNull); // nada que guardar todavía
      expect(find.text('Somos un equipo de Medellín.'), findsOneWidget);
    });
    await show(t, '28_inmo_pagina_editada', screen, then: () async {
      _sites.clear();
      // El aviso de la medida anterior taparía los botones.
      ScaffoldMessenger.of(t.element(find.text('Tema'))).clearSnackBars();
      await t.pump(const Duration(seconds: 1));
      await tap(find.text('Nocturno'));
      expect(find.text('Foto de portada'), findsNothing);
      await tap(find.byKey(const ValueKey('Azul')));
      await t.ensureVisible(find.text('Título'));
      await t.enterText(find.byType(TextField).first, ' Vive cerca de todo ');
      await t.pump(const Duration(seconds: 1)); // termina de desplazarse
      await tap(find.text('Botón de WhatsApp'));
      _siteFails = true;
      await tap(find.text('Guardar'));
      await settle();
      expect(find.textContaining('No pudimos guardar'), findsOneWidget);
      expect(save().onPressed, isNotNull); // no se pierde lo editado
      _siteFails = false;
      await tap(find.text('Guardar'));
      await settle();
      expect(save().onPressed, isNull);
      final s = _sites.single;
      expect(s['theme'], 'nocturno');
      expect(s['color'], '#1d4b8f');
      expect(s['title'], 'Vive cerca de todo');
      expect(s['intro'], isNull);
      expect(s['show_whatsapp'], false);
      expect(s['owner_id'], _uid);
      _sites.clear();
    });
    await show(t, '29_inmo_pagina_salir', screen, then: () async {
      await tap(find.text('Vibrante'));
      await t.binding.handlePopRoute();
      await t.pump(const Duration(milliseconds: 400));
      expect(find.text('¿Salir sin guardar?'), findsOneWidget);
    });
    _siteFails = true;
    await show(t, '30_inmo_pagina_error', screen,
        then: () async => expect(find.text('Reintentar'), findsOneWidget));
  });

  testWidgets('Inmobiliaria: conectar su dominio', (t) async {
    Future<void> tap(String text) async {
      await t.ensureVisible(find.text(text));
      await t.pump();
      await t.tap(find.text(text));
      for (var i = 0; i < 3; i++) {
        await t.runAsync(
            () => Future<void>.delayed(const Duration(milliseconds: 40)));
        await t.pump(const Duration(milliseconds: 400));
      }
    }

    const screen = AgencyDomainScreen();
    await show(t, '31_dominio', screen, then: () async {
      await t.enterText(find.byType(TextField), 'usado.com');
      await t.pump();
      await tap('Continuar');
      expect(find.textContaining('otra inmobiliaria'), findsOneWidget);
    });
    await show(t, '32_dominio_registros', screen, then: () async {
      if (_domain['domain'] == null) {
        await t.enterText(find.byType(TextField), 'casas.example');
        await t.pump();
        await tap('Continuar');
      }
      expect(find.text('192.0.2.10'), findsOneWidget);
      expect(find.text('Falta'), findsOneWidget);
    });
    await show(t, '33_dominio_revisar', screen, then: () async {
      await tap('Revisar ahora');
      expect(find.textContaining('Todavía no vemos'), findsOneWidget);
    });
    _domain['status'] = 'activo';
    await show(t, '34_dominio_activo', screen,
        then: () async => expect(find.text('Abrir mi página'), findsOneWidget));
    await show(t, '35_dominio_quitar', screen, then: () async {
      if (_domain['domain'] == null) return; // ya se quitó en la otra medida
      await tap('Quitar dominio');
      await t.tap(find.descendant(
          of: find.byType(AlertDialog), matching: find.text('Quitar dominio')));
      for (var i = 0; i < 3; i++) {
        await t.runAsync(
            () => Future<void>.delayed(const Duration(milliseconds: 40)));
        await t.pump(const Duration(milliseconds: 400));
      }
      expect(find.text('Continuar'), findsOneWidget);
    });
  });

  test('Enlace de la página de cada inmobiliaria', () {
    String url(String? slug, [String? domain]) => PropertyService.agencySiteUrl(
        {'agency_slug': slug, 'agency_domain': domain});
    expect(url('propierty'), 'https://propierty.ercada.com');
    expect(url('propierty', 'casas.example'), 'https://casas.example');
    expect(url('correo'), 'https://ercada.com/sitio/correo');
    expect(url('-mal-'), 'https://ercada.com/sitio/-mal-');
  });
}
