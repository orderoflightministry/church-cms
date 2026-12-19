<?php
/**
 * The members app page: Home (news), Events, Prayer, Give and Me tabs in one phone-sized page.
 */
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}
$o      = drma_members_opt();
$user   = wp_get_current_user();
$events = drma_members_events( 20 );
$news   = drma_members_news( 10 );
$sent   = isset( $_GET['prayer'] ) ? sanitize_key( $_GET['prayer'] ) : ''; // phpcs:ignore WordPress.Security.NonceVerification
$logo   = drma_members_icon( 192 );
?><!doctype html>
<html <?php language_attributes(); ?>>
<head>
<meta charset="<?php bloginfo( 'charset' ); ?>">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="<?php echo esc_attr( $o['color'] ); ?>">
<link rel="manifest" href="<?php echo esc_url( drma_members_asset_url( 'manifest' ) ); ?>">
<?php if ( $logo ) : ?><link rel="apple-touch-icon" href="<?php echo esc_url( $logo ); ?>"><?php endif; ?>
<title><?php echo esc_html( $o['name'] ); ?></title>
<style>:root{--app:<?php echo esc_attr( $o['color'] ); ?>}</style>
<?php wp_head(); ?>
</head>
<body class="drma-app">
<header class="app-top"><?php if ( $logo ) : ?><img src="<?php echo esc_url( $logo ); ?>" alt=""><?php endif; ?><span><?php echo esc_html( $o['name'] ); ?></span></header>
<main>
<section id="home" class="tab on">
	<?php if ( $events ) : ?>
		<h2>Coming up</h2>
		<?php foreach ( array_slice( $events, 0, 3 ) as $e ) : ?>
			<a class="card" href="<?php echo esc_url( get_permalink( $e ) ); ?>"><strong><?php echo esc_html( get_the_title( $e ) ); ?></strong><span><?php echo esc_html( drma_members_event_when( $e ) ); ?></span></a>
		<?php endforeach; ?>
	<?php endif; ?>
	<h2>News</h2>
	<?php if ( $news ) : ?>
		<?php foreach ( $news as $p ) : ?>
			<details class="card"><summary><strong><?php echo esc_html( get_the_title( $p ) ); ?></strong><span><?php echo esc_html( get_the_date( '', $p ) ); ?></span></summary><div class="post"><?php echo wp_kses_post( apply_filters( 'the_content', $p->post_content ) ); ?></div></details>
		<?php endforeach; ?>
	<?php else : ?>
		<p class="muted">No news yet.</p>
	<?php endif; ?>
</section>

<section id="events" class="tab">
	<h2>Events</h2>
	<?php if ( $events ) : ?>
		<?php foreach ( $events as $e ) : ?>
			<a class="card" href="<?php echo esc_url( get_permalink( $e ) ); ?>"><strong><?php echo esc_html( get_the_title( $e ) ); ?></strong><span><?php echo esc_html( drma_members_event_when( $e ) ); ?></span>
			<?php $venue = function_exists( 'tribe_get_venue' ) ? tribe_get_venue( $e->ID ) : ''; ?><?php if ( $venue ) : ?><span class="muted"><?php echo esc_html( $venue ); ?></span><?php endif; ?></a>
		<?php endforeach; ?>
	<?php else : ?>
		<p class="muted">No upcoming events.</p>
	<?php endif; ?>
</section>

<section id="prayer" class="tab">
	<h2>Prayer request</h2>
	<?php if ( 'thanks' === $sent ) : ?><div class="note good">Thank you. Your request was received, and we are praying with you.</div><?php endif; ?>
	<?php if ( 'missing' === $sent ) : ?><div class="note bad">Please write your name and your request.</div><?php endif; ?>
	<?php if ( 'expired' === $sent ) : ?><div class="note bad">The page had been open a long time. Please send it again.</div><?php endif; ?>
	<form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>">
		<input type="hidden" name="action" value="drma_prayer"><?php wp_nonce_field( 'drma_prayer', 'drma_nonce' ); ?>
		<label class="hp">Website<input name="website" tabindex="-1" autocomplete="off"></label>
		<label>Your name<input name="name" required value="<?php echo esc_attr( $user->exists() ? $user->display_name : '' ); ?>"></label>
		<label>Email<input type="email" name="email" value="<?php echo esc_attr( $user->exists() ? $user->user_email : '' ); ?>"></label>
		<label>Phone<input type="tel" name="phone"></label>
		<label>How can we pray for you?<textarea name="request" rows="5" required></textarea></label>
		<label class="check"><input type="checkbox" name="private" value="1"> Keep this between me and the pastors</label>
		<button class="btn">Send</button>
	</form>
</section>

<section id="give" class="tab">
	<h2>Give</h2>
	<p>Thank you for supporting the work of <?php echo esc_html( get_bloginfo( 'name' ) ); ?>.</p>
	<?php if ( $o['giving_url'] ) : ?><a class="btn" href="<?php echo esc_url( $o['giving_url'] ); ?>">Give now</a><?php else : ?><p class="muted">Online giving is not set up yet.</p><?php endif; ?>
</section>

<section id="me" class="tab">
	<h2><?php echo $user->exists() ? esc_html( $user->display_name ) : 'Welcome'; ?></h2>
	<div id="push-box" class="card" hidden><strong>Notifications</strong><span>Hear about services, events and news.</span><button type="button" class="btn" id="push-on">Turn on notifications</button></div>
	<?php if ( $user->exists() ) : ?>
		<a class="btn light" href="<?php echo esc_url( wp_logout_url( drma_members_app_url() ) ); ?>">Log out</a>
	<?php else : ?>
		<a class="btn" href="<?php echo esc_url( wp_login_url( drma_members_app_url() ) ); ?>">Log in</a>
		<?php if ( $o['signup_url'] ) : ?><a class="btn light" href="<?php echo esc_url( $o['signup_url'] ); ?>">Become a member</a><?php endif; ?>
	<?php endif; ?>
	<a class="btn light" href="<?php echo esc_url( home_url( '/' ) ); ?>">Visit the website</a>
	<p class="muted small">Add this app to your home screen from your browser's menu.</p>
</section>
</main>
<nav class="app-tabs">
	<a href="#home" data-tab="home"><span aria-hidden="true">⌂</span>Home</a>
	<a href="#events" data-tab="events"><span aria-hidden="true">▦</span>Events</a>
	<a href="#prayer" data-tab="prayer"><span aria-hidden="true">✚</span>Prayer</a>
	<a href="#give" data-tab="give"><span aria-hidden="true">♥</span>Give</a>
	<a href="#me" data-tab="me"><span aria-hidden="true">●</span>Me</a>
</nav>
<?php wp_footer(); ?>
</body>
</html>
