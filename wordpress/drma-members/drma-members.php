<?php
/**
 * Plugin Name: DRMA Members App
 * Description: A members app at /app on your site: news, events, prayer requests and giving, with no third-party services or tracking. It installs on phones and is the start page of the church's Android app. Connects to DRMA™.
 * Version: 1.1.0
 * Requires at least: 6.0
 * Requires PHP: 7.4
 * Author: Ordo Lux Publishing
 * License: Proprietary
 * Text Domain: drma-members
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

define( 'DRMA_MEMBERS_VERSION', '1.0.0' );
define( 'DRMA_MEMBERS_URL', plugin_dir_url( __FILE__ ) );
define( 'DRMA_MEMBERS_DIR', plugin_dir_path( __FILE__ ) );

/* ---------- settings ---------- */

function drma_members_defaults() {
	return array(
		'name'          => get_bloginfo( 'name' ),
		'short_name'    => mb_substr( get_bloginfo( 'name' ), 0, 12 ),
		'color'         => '#3b5bdb',
		'icon_id'       => 0,
		'news_category' => 'announcements',
		'giving_url'    => '',
		'signup_url'    => home_url( '/members/' ),
		'notify_email'  => get_option( 'admin_email' ),
		'assetlinks'    => '',
		'key'           => '',
	);
}

function drma_members_opt( $k = null ) {
	$o = wp_parse_args( get_option( 'drma_members', array() ), drma_members_defaults() );
	return null === $k ? $o : $o[ $k ];
}

register_activation_hook( __FILE__, function () {
	$o = drma_members_opt();
	if ( ! $o['key'] ) {
		$o['key'] = wp_generate_password( 40, false );
	}
	update_option( 'drma_members', $o );
	drma_members_rewrites();
	flush_rewrite_rules();
} );
register_deactivation_hook( __FILE__, 'flush_rewrite_rules' );

/* ---------- prayer requests ---------- */

add_action( 'init', function () {
	register_post_type( 'drma_prayer', array(
		'labels'          => array(
			'name'          => 'Prayer Requests',
			'singular_name' => 'Prayer Request',
			'menu_name'     => 'Prayer Requests',
		),
		'public'          => false,
		'show_ui'         => true,
		'show_in_menu'    => true,
		'menu_icon'       => 'dashicons-heart',
		'supports'        => array( 'title', 'editor' ),
		'capability_type' => 'post',
		'capabilities'    => array( 'create_posts' => 'do_not_allow' ),
		'map_meta_cap'    => true,
	) );
	drma_members_rewrites();
} );

add_filter( 'manage_drma_prayer_posts_columns', function ( $cols ) {
	return array( 'cb' => $cols['cb'], 'title' => 'Request', 'drma_from' => 'From', 'drma_private' => 'Confidential', 'drma_drma' => 'In DRMA', 'date' => 'Date' );
} );
add_action( 'manage_drma_prayer_posts_custom_column', function ( $col, $id ) {
	if ( 'drma_from' === $col ) {
		echo esc_html( trim( get_post_meta( $id, 'drma_name', true ) . ' ' . get_post_meta( $id, 'drma_email', true ) . ' ' . get_post_meta( $id, 'drma_phone', true ) ) );
	} elseif ( 'drma_private' === $col ) {
		echo get_post_meta( $id, 'drma_private', true ) ? 'Yes' : '';
	} elseif ( 'drma_drma' === $col ) {
		echo get_post_meta( $id, 'drma_received', true ) ? 'Yes' : '';
	}
}, 10, 2 );

add_action( 'admin_post_nopriv_drma_prayer', 'drma_members_save_prayer' );
add_action( 'admin_post_drma_prayer', 'drma_members_save_prayer' );
function drma_members_save_prayer() {
	$back = drma_members_app_url( '#prayer' );
	if ( ! isset( $_POST['drma_nonce'] ) || ! wp_verify_nonce( sanitize_text_field( wp_unslash( $_POST['drma_nonce'] ) ), 'drma_prayer' ) ) {
		wp_safe_redirect( add_query_arg( 'prayer', 'expired', $back ) );
		exit;
	}
	// Honeypot: people never see this field; spam robots fill it in.
	if ( ! empty( $_POST['website'] ) ) {
		wp_safe_redirect( add_query_arg( 'prayer', 'thanks', $back ) );
		exit;
	}
	$user    = wp_get_current_user();
	$name    = sanitize_text_field( wp_unslash( $_POST['name'] ?? '' ) );
	$email   = sanitize_email( wp_unslash( $_POST['email'] ?? '' ) );
	$phone   = sanitize_text_field( wp_unslash( $_POST['phone'] ?? '' ) );
	$request = sanitize_textarea_field( wp_unslash( $_POST['request'] ?? '' ) );
	if ( $user->exists() ) {
		$name  = $name ? $name : $user->display_name;
		$email = $email ? $email : $user->user_email;
	}
	if ( ! $request || ! $name ) {
		wp_safe_redirect( add_query_arg( 'prayer', 'missing', $back ) );
		exit;
	}
	$id = wp_insert_post( array(
		'post_type'    => 'drma_prayer',
		'post_status'  => 'private',
		'post_title'   => wp_trim_words( $request, 10, '…' ),
		'post_content' => $request,
	) );
	if ( $id && ! is_wp_error( $id ) ) {
		update_post_meta( $id, 'drma_name', $name );
		update_post_meta( $id, 'drma_email', $email );
		update_post_meta( $id, 'drma_phone', $phone );
		update_post_meta( $id, 'drma_private', empty( $_POST['private'] ) ? 0 : 1 );
		update_post_meta( $id, 'drma_user', $user->exists() ? $user->ID : 0 );
		$to = drma_members_opt( 'notify_email' );
		if ( $to ) {
			// The notice carries no name, contact details or request text: those stay on the website until DRMA collects them.
			wp_mail( $to, 'A new prayer request has arrived', "A new prayer request was sent from the members app.\n\nRead it in DRMA, in the Care Log, once DRMA has collected it." );
		}
	}
	wp_safe_redirect( add_query_arg( 'prayer', 'thanks', $back ) );
	exit;
}

/* ---------- addresses: /app, its manifest and service worker, and the Android app link ---------- */

function drma_members_rewrites() {
	add_rewrite_rule( '^app/?$', 'index.php?drma_app=shell', 'top' );
	add_rewrite_rule( '^app/manifest\.webmanifest$', 'index.php?drma_app=manifest', 'top' );
	add_rewrite_rule( '^app/sw\.js$', 'index.php?drma_app=sw', 'top' );
	add_rewrite_rule( '^\.well-known/assetlinks\.json$', 'index.php?drma_app=assetlinks', 'top' );
}
add_filter( 'query_vars', function ( $v ) {
	$v[] = 'drma_app';
	return $v;
} );
// WordPress would add a slash to /app/sw.js and the other files; they must stay exactly where the browser asks.
add_filter( 'redirect_canonical', function ( $to ) {
	return get_query_var( 'drma_app' ) ? false : $to;
} );

// Works with or without pretty permalinks.
function drma_members_app_url( $tail = '' ) {
	return ( get_option( 'permalink_structure' ) ? home_url( '/app/' ) : add_query_arg( 'drma_app', 'shell', home_url( '/' ) ) ) . $tail;
}
function drma_members_asset_url( $what ) {
	return get_option( 'permalink_structure' ) ? home_url( '/app/' . ( 'manifest' === $what ? 'manifest.webmanifest' : 'sw.js' ) ) : add_query_arg( 'drma_app', $what, home_url( '/' ) );
}

function drma_members_icon( $size ) {
	$id = (int) drma_members_opt( 'icon_id' );
	if ( $id ) {
		$src = wp_get_attachment_image_src( $id, array( $size, $size ) );
		if ( $src ) {
			return $src[0];
		}
	}
	return get_site_icon_url( $size );
}

add_action( 'template_redirect', function () {
	$what = get_query_var( 'drma_app' );
	if ( ! $what ) {
		return;
	}
	$o = drma_members_opt();
	if ( 'manifest' === $what ) {
		$icons = array();
		foreach ( array( 192, 512 ) as $s ) {
			$u = drma_members_icon( $s );
			if ( $u ) {
				$icons[] = array( 'src' => $u, 'sizes' => "{$s}x{$s}", 'type' => 'image/png', 'purpose' => 'any' );
			}
		}
		$scope = get_option( 'permalink_structure' ) ? wp_make_link_relative( home_url( '/app/' ) ) : wp_make_link_relative( home_url( '/' ) );
		header( 'Content-Type: application/manifest+json; charset=utf-8' );
		echo wp_json_encode( array(
			'id'               => $scope,
			'name'             => $o['name'],
			'short_name'       => $o['short_name'],
			'description'      => get_bloginfo( 'description' ),
			'start_url'        => wp_make_link_relative( drma_members_app_url() ),
			'scope'            => $scope,
			'display'          => 'standalone',
			'orientation'      => 'portrait',
			'background_color' => '#ffffff',
			'theme_color'      => $o['color'],
			'icons'            => $icons,
		), JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT );
		exit;
	}
	if ( 'sw' === $what ) {
		header( 'Content-Type: application/javascript; charset=utf-8' );
		header( 'Service-Worker-Allowed: /' );
		header( 'Cache-Control: no-cache' );
		$js = file_get_contents( DRMA_MEMBERS_DIR . 'assets/sw.js' ); // phpcs:ignore WordPress.WP.AlternativeFunctions
		echo str_replace( array( '__APP_URL__', '__VERSION__' ), array( esc_url_raw( drma_members_app_url() ), DRMA_MEMBERS_VERSION ), $js ); // phpcs:ignore WordPress.Security.EscapeOutput
		exit;
	}
	if ( 'assetlinks' === $what ) {
		header( 'Content-Type: application/json' );
		echo $o['assetlinks'] ? $o['assetlinks'] : '[]'; // phpcs:ignore WordPress.Security.EscapeOutput -- validated JSON saved by an administrator.
		exit;
	}
	if ( 'shell' === $what ) {
		status_header( 200 );
		nocache_headers();
		include DRMA_MEMBERS_DIR . 'app-page.php';
		exit;
	}
} );

// The app page loads only its own files: no theme files, and no third-party scripts (no tracking, analytics or push services).
add_action( 'wp_enqueue_scripts', function () {
	if ( 'shell' !== get_query_var( 'drma_app' ) ) {
		return;
	}
	global $wp_styles, $wp_scripts;
	$keep = '/^drma-members/i';
	foreach ( (array) $wp_styles->queue as $h ) {
		if ( ! preg_match( $keep, $h ) ) {
			wp_dequeue_style( $h );
		}
	}
	foreach ( (array) $wp_scripts->queue as $h ) {
		if ( ! preg_match( $keep, $h ) ) {
			wp_dequeue_script( $h );
		}
	}
	wp_enqueue_style( 'drma-members', DRMA_MEMBERS_URL . 'assets/app.css', array(), DRMA_MEMBERS_VERSION );
	wp_enqueue_script( 'drma-members', DRMA_MEMBERS_URL . 'assets/app.js', array(), DRMA_MEMBERS_VERSION, true );
	wp_localize_script( 'drma-members', 'DRMA_APP', array( 'sw' => drma_members_asset_url( 'sw' ), 'scope' => get_option( 'permalink_structure' ) ? wp_make_link_relative( home_url( '/app/' ) ) : wp_make_link_relative( home_url( '/' ) ) ) );
}, 9999 );

/* ---------- what the app shows ---------- */

function drma_members_news( $n = 10 ) {
	$cat  = get_category_by_slug( drma_members_opt( 'news_category' ) );
	$args = array( 'post_type' => 'post', 'post_status' => 'publish', 'posts_per_page' => $n, 'ignore_sticky_posts' => true );
	if ( $cat ) {
		$args['cat'] = $cat->term_id;
	}
	return get_posts( $args );
}

function drma_members_events( $n = 20 ) {
	if ( function_exists( 'tribe_get_events' ) ) {
		return tribe_get_events( array( 'start_date' => current_time( 'mysql' ), 'posts_per_page' => $n, 'eventDisplay' => 'list' ) );
	}
	return array();
}

function drma_members_event_when( $post ) {
	if ( function_exists( 'tribe_get_start_date' ) ) {
		$all = function_exists( 'tribe_event_is_all_day' ) && tribe_event_is_all_day( $post );
		return tribe_get_start_date( $post, ! $all, get_option( 'date_format' ) . ( $all ? '' : ', ' . get_option( 'time_format' ) ) );
	}
	return get_the_date( '', $post );
}

/* ---------- connection for DRMA™ ---------- */

function drma_members_auth( WP_REST_Request $r ) {
	$key = drma_members_opt( 'key' );
	$got = (string) $r->get_header( 'x-drma-key' );
	return $key && $got && hash_equals( $key, $got );
}

add_action( 'rest_api_init', function () {
	register_rest_route( 'drma/v1', '/ping', array(
		'methods'             => 'GET',
		'permission_callback' => 'drma_members_auth',
		'callback'            => function () {
			return array( 'ok' => true, 'name' => get_bloginfo( 'name' ), 'app' => drma_members_app_url(), 'events_calendar' => function_exists( 'tribe_get_events' ), 'version' => DRMA_MEMBERS_VERSION );
		},
	) );
	register_rest_route( 'drma/v1', '/prayers', array(
		'methods'             => 'GET',
		'permission_callback' => 'drma_members_auth',
		'callback'            => function () {
			// Requests DRMA already holds are deleted from the website for good (older versions only marked them received).
			$done = get_posts( array( 'post_type' => 'drma_prayer', 'post_status' => 'any', 'posts_per_page' => 200, 'fields' => 'ids',
				'meta_query' => array( array( 'key' => 'drma_received', 'compare' => 'EXISTS' ) ) ) ); // phpcs:ignore WordPress.DB.SlowDBQuery
			foreach ( $done as $old_id ) {
				wp_delete_post( $old_id, true );
			}
			$posts = get_posts( array(
				'post_type'      => 'drma_prayer',
				'post_status'    => array( 'private', 'publish', 'draft' ),
				'posts_per_page' => 100,
				'orderby'        => 'date',
				'order'          => 'ASC',
				'meta_query'     => array( array( 'key' => 'drma_received', 'compare' => 'NOT EXISTS' ) ), // phpcs:ignore WordPress.DB.SlowDBQuery
			) );
			return array_map( function ( $p ) {
				return array(
					'id'      => $p->ID,
					'date'    => get_the_date( 'Y-m-d', $p ),
					'name'    => get_post_meta( $p->ID, 'drma_name', true ),
					'email'   => get_post_meta( $p->ID, 'drma_email', true ),
					'phone'   => get_post_meta( $p->ID, 'drma_phone', true ),
					'private' => (bool) get_post_meta( $p->ID, 'drma_private', true ),
					'request' => $p->post_content,
				);
			}, $posts );
		},
	) );
	register_rest_route( 'drma/v1', '/prayers/(?P<id>\d+)/received', array(
		'methods'             => 'POST',
		'permission_callback' => 'drma_members_auth',
		'callback'            => function ( WP_REST_Request $r ) {
			$p = get_post( (int) $r['id'] );
			if ( ! $p || 'drma_prayer' !== $p->post_type ) {
				return new WP_Error( 'not_found', 'Prayer request not found.', array( 'status' => 404 ) );
			}
			// DRMA has saved it in the Care Log: delete it from the website for good, with its details and revisions (no trash).
			wp_delete_post( $p->ID, true );
			return array( 'ok' => true, 'deleted' => true );
		},
	) );
	register_rest_route( 'drma/v1', '/news', array(
		'methods'             => 'POST',
		'permission_callback' => 'drma_members_auth',
		'callback'            => function ( WP_REST_Request $r ) {
			$title = sanitize_text_field( (string) $r['title'] );
			$text  = sanitize_textarea_field( (string) $r['text'] );
			if ( ! $title || ! $text ) {
				return new WP_Error( 'missing', 'A title and text are needed.', array( 'status' => 400 ) );
			}
			$slug = drma_members_opt( 'news_category' );
			$cat  = get_category_by_slug( $slug );
			if ( $cat ) {
				$cid = $cat->term_id;
			} else {
				$t = wp_insert_term( ucwords( str_replace( '-', ' ', $slug ) ), 'category', array( 'slug' => $slug ) );
				if ( is_wp_error( $t ) ) {
					return $t;
				}
				$cid = $t['term_id'];
			}
			$admins = get_users( array( 'role' => 'administrator', 'number' => 1, 'fields' => 'ID' ) );
			$id     = wp_insert_post( array(
				'post_type'     => 'post',
				'post_status'   => 'publish',
				'post_title'    => $title,
				'post_content'  => wpautop( esc_html( $text ) ),
				'post_category' => array( $cid ),
				'post_author'   => $admins ? (int) $admins[0] : 0,
			), true );
			if ( is_wp_error( $id ) ) {
				return $id;
			}
			return array( 'id' => $id, 'url' => get_permalink( $id ) );
		},
	) );
} );

/* ---------- settings page ---------- */

add_action( 'admin_menu', function () {
	add_options_page( 'DRMA Members App', 'DRMA Members App', 'manage_options', 'drma-members', 'drma_members_settings_page' );
} );

add_action( 'admin_init', function () {
	register_setting( 'drma_members', 'drma_members', array(
		'sanitize_callback' => function ( $in ) {
			$o   = drma_members_opt();
			$out = $o;
			foreach ( array( 'name', 'short_name', 'news_category' ) as $k ) {
				if ( isset( $in[ $k ] ) ) {
					$out[ $k ] = sanitize_text_field( $in[ $k ] );
				}
			}
			$out['news_category'] = sanitize_title( $out['news_category'] ? $out['news_category'] : 'announcements' );
			$out['color']         = sanitize_hex_color( $in['color'] ?? '' ) ? sanitize_hex_color( $in['color'] ) : $o['color'];
			$out['icon_id']       = absint( $in['icon_id'] ?? 0 );
			foreach ( array( 'giving_url', 'signup_url' ) as $k ) {
				$out[ $k ] = esc_url_raw( $in[ $k ] ?? '' );
			}
			$out['notify_email'] = sanitize_email( $in['notify_email'] ?? '' );
			$links               = trim( wp_unslash( $in['assetlinks'] ?? '' ) );
			if ( '' === $links || is_array( json_decode( $links, true ) ) ) {
				$out['assetlinks'] = $links;
			} else {
				add_settings_error( 'drma_members', 'assetlinks', 'The Android app link (assetlinks.json) is not valid JSON, so it was not saved. Paste the whole file from PWABuilder.' );
			}
			if ( ! empty( $in['new_key'] ) || ! $out['key'] ) {
				$out['key'] = wp_generate_password( 40, false );
			}
			return $out;
		},
	) );
} );

function drma_members_settings_page() {
	$o = drma_members_opt();
	wp_enqueue_media();
	?>
	<div class="wrap"><h1>DRMA Members App</h1>
	<p>Your members app is at <a href="<?php echo esc_url( drma_members_app_url() ); ?>" target="_blank"><?php echo esc_html( drma_members_app_url() ); ?></a>. Members can add it to their home screen, and it is the page the Android app opens.</p>
	<?php if ( ! drma_members_icon( 512 ) ) : ?><div class="notice notice-warning inline"><p>Choose an app icon below. Phones and the Android app need one.</p></div><?php endif; ?>
	<?php if ( ! function_exists( 'tribe_get_events' ) ) : ?><div class="notice notice-warning inline"><p>The Events Calendar plugin is not active, so the app's Events tab will be empty.</p></div><?php endif; ?>
	<form method="post" action="options.php"><?php settings_fields( 'drma_members' ); ?>
	<table class="form-table" role="presentation">
	<tr><th>App name</th><td><input class="regular-text" name="drma_members[name]" value="<?php echo esc_attr( $o['name'] ); ?>"></td></tr>
	<tr><th>Short name (under the icon)</th><td><input name="drma_members[short_name]" maxlength="12" value="<?php echo esc_attr( $o['short_name'] ); ?>"></td></tr>
	<tr><th>Color</th><td><input type="color" name="drma_members[color]" value="<?php echo esc_attr( $o['color'] ); ?>"></td></tr>
	<tr><th>App icon</th><td><input type="hidden" id="drma-icon" name="drma_members[icon_id]" value="<?php echo (int) $o['icon_id']; ?>"><img id="drma-icon-img" src="<?php echo esc_url( drma_members_icon( 96 ) ); ?>" alt="" style="width:64px;height:64px;vertical-align:middle;border-radius:12px;background:#eee<?php echo drma_members_icon( 96 ) ? '' : ';display:none'; ?>"> <button type="button" class="button" id="drma-icon-pick">Choose image</button>
		<p class="description">A square PNG, at least 512 by 512 pixels. If none is chosen, the site icon from Appearance, Customize, Site Identity is used.</p></td></tr>
	<tr><th>News category</th><td><input name="drma_members[news_category]" value="<?php echo esc_attr( $o['news_category'] ); ?>"><p class="description">Posts in this category show on the app's Home tab. DRMA™ posts its announcements here.</p></td></tr>
	<tr><th>Giving page</th><td><input class="regular-text" name="drma_members[giving_url]" value="<?php echo esc_attr( $o['giving_url'] ); ?>" placeholder="https://"></td></tr>
	<tr><th>Sign-up page</th><td><input class="regular-text" name="drma_members[signup_url]" value="<?php echo esc_attr( $o['signup_url'] ); ?>"></td></tr>
	<tr><th>Email new prayer requests to</th><td><input class="regular-text" name="drma_members[notify_email]" value="<?php echo esc_attr( $o['notify_email'] ); ?>"></td></tr>
	<tr><th>Android app link</th><td><textarea name="drma_members[assetlinks]" rows="6" class="large-text code" placeholder="Paste assetlinks.json from PWABuilder here"><?php echo esc_textarea( $o['assetlinks'] ); ?></textarea>
		<p class="description">Shown at <code><?php echo esc_html( home_url( '/.well-known/assetlinks.json' ) ); ?></code>. It proves the Android app belongs to this site, so the app opens without a browser address bar.</p></td></tr>
	<tr><th>DRMA™ connection key</th><td><input class="regular-text code" readonly value="<?php echo esc_attr( $o['key'] ); ?>" onclick="this.select()"> <label><input type="checkbox" name="drma_members[new_key]" value="1"> Make a new key</label>
		<p class="description">Paste this into DRMA™, Messages, Set up, Members app. Keep it private.</p></td></tr>
	</table><?php submit_button(); ?></form></div>
	<script>
	document.getElementById('drma-icon-pick').onclick = function () {
		var f = wp.media({ title: 'App icon', library: { type: 'image' }, multiple: false });
		f.on('select', function () { var a = f.state().get('selection').first().toJSON(); document.getElementById('drma-icon').value = a.id; var i = document.getElementById('drma-icon-img'); i.src = a.url; i.style.display = ''; });
		f.open();
	};
	</script>
	<?php
}

add_filter( 'plugin_action_links_' . plugin_basename( __FILE__ ), function ( $l ) {
	array_unshift( $l, '<a href="' . esc_url( admin_url( 'options-general.php?page=drma-members' ) ) . '">Settings</a>' );
	return $l;
} );
