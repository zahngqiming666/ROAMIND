// Shared cover on the shelf, in the editor, and on the open book.
export function jacket(tone, title, escape) {
 const color=['paper','ocean','coral','sand','moss'].includes(tone)?tone:'moss';
 return '<div class="rm-book-jacket" data-cover-tone="'+color+'" aria-hidden="true"><div class="rm-jacket-print"><small>私人手账</small><strong>'+escape(title||'游心')+'</strong><i>ROAMIND</i></div></div>';
}

export function createBookButton(icon) {
 return '<button type="button" class="rm-book-create" data-action="jx-new-journey">'+icon+'<span>新建手账</span></button>';
}

export function exampleLink(){
 return '<a class="jx-field-book rm-example-book" href="/example/index.html"><img src="/images/v13/blue-moon-valley.jpg" alt=""><span><small>游心示例手账</small><strong>山与水之间</strong><span>翻阅三个片刻 ›</span></span></a>';
}

export function emptyBooks(escape) {
 return '<section class="rm-book-invitation"><div class="rm-empty-art">'+jacket('moss','沿途',escape)+'</div><div><h2>第一本手账，<br>从这里开始。</h2><p>给它取个名字，把一路上的照片、声音和文字收在一起。</p></div></section>';
}

export function bookToolbarLink(){
 return '<a href="#journeys" class="rm-books-return"><span aria-hidden="true">‹</span> 返回书架</a>';
}

